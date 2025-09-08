#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

interface CVEmailServerConfig {
  cvPdfPath: string;
  smtpHost: string;
  smtpPort: number;
  emailUser: string;
  emailPassword: string;
}

class CVEmailMCPServer {
  private server: Server;
  private cvContent: string = '';
  private config: CVEmailServerConfig;
  private transporter: nodemailer.Transporter;

  constructor() {
    this.server = new Server(
      {
        name: 'cv-email-mcp-server',
        version: '1.0.0',
      }
    );

    this.config = {
      cvPdfPath: process.env.CV_PDF_PATH || 'resume.pdf',
      smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
      smtpPort: parseInt(process.env.SMTP_PORT || '587'),
      emailUser: process.env.EMAIL_USER || '',
      emailPassword: process.env.EMAIL_PASSWORD || '',
    };

    // Setup email transporter
    this.transporter = nodemailer.createTransport({
      host: this.config.smtpHost,
      port: this.config.smtpPort,
      secure: false,
      auth: {
        user: this.config.emailUser,
        pass: this.config.emailPassword,
      },
    });

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // List available resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      return {
        resources: [
          {
            uri: 'cv://content',
            name: 'CV Content',
            description: 'Parsed content from your CV/resume PDF',
            mimeType: 'text/plain',
          },
        ],
      };
    });

    // Read resource content
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const { uri } = request.params;
      
      if (uri === 'cv://content') {
        if (!this.cvContent) {
          await this.loadCV();
        }
        return {
          contents: [
            {
              uri,
              mimeType: 'text/plain',
              text: this.cvContent,
            },
          ],
        };
      }
      
      throw new Error(`Unknown resource: ${uri}`);
    });

    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'parse_cv',
            description: 'Parse and load CV content from PDF file',
            inputSchema: {
              type: 'object',
              properties: {
                pdf_path: {
                  type: 'string',
                  description: 'Path to the PDF file (optional, uses default if not provided)',
                },
              },
            },
          },
          {
            name: 'ask_cv',
            description: 'Ask questions about your CV content',
            inputSchema: {
              type: 'object',
              properties: {
                question: {
                  type: 'string',
                  description: 'Question about your CV/resume',
                },
              },
              required: ['question'],
            },
          },
          {
            name: 'send_email',
            description: 'Send an email notification',
            inputSchema: {
              type: 'object',
              properties: {
                recipient: {
                  type: 'string',
                  description: 'Email address of the recipient',
                },
                subject: {
                  type: 'string',
                  description: 'Email subject line',
                },
                body: {
                  type: 'string',
                  description: 'Email body content',
                },
              },
              required: ['recipient', 'subject', 'body'],
            },
          },
        ],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      switch (name) {
        case 'parse_cv':
          return await this.handleParseCV(args);
        case 'ask_cv':
          return await this.handleAskCV(args);
        case 'send_email':
          return await this.handleSendEmail(args);
        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    });
  }

  private async loadCV(): Promise<void> {
    if (!this.cvContent) {
      try {
        await this.parseCV(this.config.cvPdfPath);
      } catch (error) {
        // Don't throw here, let the calling method handle the error
        console.error('Failed to load CV:', error);
      }
    }
  }

  private async parseCV(pdfPath: string): Promise<string> {
    try {
      const resolvedPath = path.resolve(pdfPath);
      const pdfBuffer = await fs.readFile(resolvedPath);
      
      // Extract text from PDF using pdf-parse
      const data = await pdfParse(pdfBuffer);
      this.cvContent = data.text.trim();
      return `Successfully parsed CV from ${pdfPath}. Content length: ${this.cvContent.length} characters.`;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Error parsing PDF: ${errorMessage}`);
    }
  }



  private async handleParseCV(args: any) {
    const pdfPath = args?.pdf_path || this.config.cvPdfPath;
    
    try {
      const result = await this.parseCV(pdfPath);
      return {
        content: [
          {
            type: 'text',
            text: result,
          },
        ],
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [
          {
            type: 'text',
            text: errorMessage,
          },
        ],
      };
    }
  }

  private async handleAskCV(args: any) {
    const question = args?.question;
    if (!question) {
      throw new Error('Question is required');
    }

    if (!this.cvContent) {
      await this.loadCV();
    }

    if (!this.cvContent) {
      return {
        content: [
          {
            type: 'text',
            text: 'No CV content available. Please parse your CV first using the parse_cv tool.',
          },
        ],
      };
    }

    const answer = this.answerCVQuestion(question);
    
    return {
      content: [
        {
          type: 'text',
          text: answer,
        },
      ],
    };
  }

  private answerCVQuestion(question: string): string {
    const questionLower = question.toLowerCase();
    const cvLines = this.cvContent.split('\n');
    const cvLower = this.cvContent.toLowerCase();

    // === BASIC PERSONAL INFORMATION ===
    
    // Name questions
    if (questionLower.includes('name') || questionLower.includes('who am i') || questionLower.includes('who are you')) {
      const nameMatch = this.cvContent.match(/^([A-Z][a-z]+ [A-Z][a-z]+)/m) || 
                       this.cvContent.match(/([A-Z][A-Z\s]+)/) ||
                       cvLines.find(line => line.match(/^[A-Z][a-z]+ [A-Z][a-z]+/));
      if (nameMatch) {
        return `Your name is ${typeof nameMatch === 'string' ? nameMatch : nameMatch[1] || nameMatch[0]}.`;
      }
    }

    // Contact information
    if (questionLower.includes('contact') || questionLower.includes('phone') || questionLower.includes('email') || questionLower.includes('reach')) {
      const contactInfo = [];
      const emailMatch = this.cvContent.match(/[\w.-]+@[\w.-]+\.\w+/);
      const phoneMatch = this.cvContent.match(/[\+]?[\d\s\-\(\)]{10,}/);
      const linkedinMatch = this.cvContent.match(/linkedin\.com\/in\/[\w-]+/);
      const githubMatch = this.cvContent.match(/github\.com\/[\w-]+/);
      
      if (emailMatch) contactInfo.push(`Email: ${emailMatch[0]}`);
      if (phoneMatch) contactInfo.push(`Phone: ${phoneMatch[0]}`);
      if (linkedinMatch) contactInfo.push(`LinkedIn: ${linkedinMatch[0]}`);
      if (githubMatch) contactInfo.push(`GitHub: ${githubMatch[0]}`);
      
      if (contactInfo.length > 0) {
        return `Here's your contact information:\n${contactInfo.join('\n')}`;
      }
    }

    // === EXPERIENCE & CAREER ===

    // Current/Recent position
    if (questionLower.includes('current') || questionLower.includes('last position') || questionLower.includes('recent job') || questionLower.includes('working at')) {
      const experienceSection = this.findSection(cvLines, ['experience', 'employment', 'work history', 'professional experience']);
      if (experienceSection.length > 0) {
        return `Based on your CV, here's information about your recent position:\n${experienceSection.slice(0, 5).join('\n')}`;
      }
    }

    // Career progression/timeline
    if (questionLower.includes('career progression') || questionLower.includes('work history') || questionLower.includes('job timeline')) {
      const experienceSection = this.findSection(cvLines, ['experience', 'employment', 'work history']);
      if (experienceSection.length > 0) {
        return `Here's your career progression:\n${experienceSection.join('\n')}`;
      }
    }

    // Years of experience
    if (questionLower.includes('years of experience') || questionLower.includes('how long') || questionLower.includes('experience duration')) {
      const dates = this.cvContent.match(/\b(20\d{2}|19\d{2})\b/g);
      if (dates && dates.length >= 2) {
        const years = dates.map(d => parseInt(d)).sort();
        const experience = new Date().getFullYear() - Math.min(...years);
        return `Based on the dates in your CV, you have approximately ${experience} years of professional experience.`;
      }
    }

    // === TECHNICAL SKILLS ===

    // Programming languages
    if (questionLower.includes('programming language') || questionLower.includes('coding language') || questionLower.includes('languages you know')) {
      const languages = ['javascript', 'python', 'java', 'c++', 'c#', 'php', 'ruby', 'go', 'rust', 'swift', 'kotlin', 'typescript', 'sql', 'html', 'css'];
      const foundLanguages = languages.filter(lang => cvLower.includes(lang));
      if (foundLanguages.length > 0) {
        return `Programming languages you know: ${foundLanguages.join(', ')}`;
      }
    }

    // Frameworks and technologies
    if (questionLower.includes('framework') || questionLower.includes('technolog') || questionLower.includes('tech stack')) {
      const frameworks = ['react', 'angular', 'vue', 'node.js', 'express', 'django', 'flask', 'spring', 'laravel', 'rails', 'next.js', 'nuxt'];
      const foundFrameworks = frameworks.filter(fw => cvLower.includes(fw));
      if (foundFrameworks.length > 0) {
        return `Frameworks and technologies you work with: ${foundFrameworks.join(', ')}`;
      }
    }

    // Cloud and DevOps
    if (questionLower.includes('cloud') || questionLower.includes('aws') || questionLower.includes('devops') || questionLower.includes('deployment')) {
      const cloudTech = ['aws', 'azure', 'gcp', 'docker', 'kubernetes', 'jenkins', 'ci/cd', 'terraform', 'ansible'];
      const foundCloud = cloudTech.filter(tech => cvLower.includes(tech));
      if (foundCloud.length > 0) {
        return `Cloud and DevOps technologies: ${foundCloud.join(', ')}`;
      }
    }

    // Databases
    if (questionLower.includes('database') || questionLower.includes('db') || questionLower.includes('sql')) {
      const databases = ['mysql', 'postgresql', 'mongodb', 'redis', 'sqlite', 'oracle', 'sql server', 'dynamodb', 'cassandra'];
      const foundDbs = databases.filter(db => cvLower.includes(db));
      if (foundDbs.length > 0) {
        return `Databases you work with: ${foundDbs.join(', ')}`;
      }
    }

    // === EDUCATION ===

    // Education/Degree
    if (questionLower.includes('education') || questionLower.includes('degree') || questionLower.includes('university') || questionLower.includes('college') || questionLower.includes('studied')) {
      const educationSection = this.findSection(cvLines, ['education', 'academic', 'degree', 'university', 'college']);
      if (educationSection.length > 0) {
        return `Here's your education information:\n${educationSection.slice(0, 5).join('\n')}`;
      }
    }

    // GPA/Grades
    if (questionLower.includes('gpa') || questionLower.includes('grade') || questionLower.includes('cgpa')) {
      const gpaMatch = this.cvContent.match(/(?:gpa|cgpa):\s*(\d+\.?\d*)/i);
      if (gpaMatch) {
        return `Your GPA/CGPA is ${gpaMatch[1]}`;
      }
    }

    // === PROJECTS ===

    // Projects
    if (questionLower.includes('project') || questionLower.includes('built') || questionLower.includes('developed')) {
      const projectsSection = this.findSection(cvLines, ['projects', 'personal projects', 'work projects', 'portfolio']);
      if (projectsSection.length > 0) {
        return `Here are your projects:\n${projectsSection.join('\n')}`;
      }
    }

    // === ACHIEVEMENTS & CERTIFICATIONS ===

    // Achievements/Awards
    if (questionLower.includes('achievement') || questionLower.includes('award') || questionLower.includes('honor') || questionLower.includes('recognition')) {
      const achievementsSection = this.findSection(cvLines, ['achievements', 'awards', 'honors', 'recognition', 'accomplishments']);
      if (achievementsSection.length > 0) {
        return `Here are your achievements:\n${achievementsSection.join('\n')}`;
      }
    }

    // Certifications
    if (questionLower.includes('certification') || questionLower.includes('certified') || questionLower.includes('license')) {
      const certSection = this.findSection(cvLines, ['certifications', 'certificates', 'licensed', 'certified']);
      if (certSection.length > 0) {
        return `Here are your certifications:\n${certSection.join('\n')}`;
      }
    }

    // === ADVANCED ANALYSIS ===

    // Strengths/Expertise
    if (questionLower.includes('strength') || questionLower.includes('expertise') || questionLower.includes('good at') || questionLower.includes('specialize')) {
      const skillsSection = this.findSection(cvLines, ['skills', 'technical skills', 'competencies', 'expertise']);
      const experienceSection = this.findSection(cvLines, ['experience', 'employment']);
      
      if (skillsSection.length > 0) {
        return `Based on your CV, your key strengths include:\n${skillsSection.slice(0, 6).join('\n')}`;
      } else if (experienceSection.length > 0) {
        return `Based on your experience, your expertise areas include:\n${experienceSection.slice(0, 4).join('\n')}`;
      }
    }

    // Career goals/Interests
    if (questionLower.includes('interest') || questionLower.includes('passion') || questionLower.includes('goal') || questionLower.includes('objective')) {
      const interestsSection = this.findSection(cvLines, ['interests', 'technical interests', 'career objective', 'goals']);
      if (interestsSection.length > 0) {
        return `Your interests and goals:\n${interestsSection.join('\n')}`;
      }
    }

    // Industry/Domain
    if (questionLower.includes('industry') || questionLower.includes('domain') || questionLower.includes('field') || questionLower.includes('sector')) {
      const companies = this.extractCompanies();
      if (companies.length > 0) {
        return `You have experience in companies/organizations: ${companies.join(', ')}`;
      }
    }

    // Salary/Compensation (if mentioned)
    if (questionLower.includes('salary') || questionLower.includes('compensation') || questionLower.includes('pay')) {
      return `Salary information is typically not included in CVs for privacy reasons.`;
    }

    // === GENERAL SKILLS QUESTIONS ===

    // All skills
    if (questionLower.includes('skills') || questionLower.includes('technical skills') || questionLower.includes('abilities')) {
      const skillsSection = this.findSection(cvLines, ['skills', 'technical skills', 'competencies']);
      if (skillsSection.length > 0) {
        return `Here are your skills from your CV:\n${skillsSection.slice(0, 8).join('\n')}`;
      }
    }

    // === CONTEXTUAL KEYWORD SEARCH ===

    // Enhanced keyword matching with context
    const keywords = question.toLowerCase().split(' ').filter(word => word.length > 3);
    const relevantLines = cvLines.filter(line => 
      keywords.some(keyword => line.toLowerCase().includes(keyword))
    );

    if (relevantLines.length > 0) {
      return `Found relevant information in your CV:\n${relevantLines.slice(0, 10).join('\n')}`;
    }

    // === FALLBACK WITH SUGGESTIONS ===
    
    return `I couldn't find specific information about "${question}" in your CV. 

Try asking about:
• Personal info: "What is my name?", "What's my contact information?"
• Experience: "What's my current role?", "What's my work history?"
• Skills: "What programming languages do I know?", "What are my technical skills?"
• Education: "Where did I study?", "What's my degree?"
• Projects: "What projects have I worked on?"
• Achievements: "What are my achievements?"

Here's a brief overview of your CV:
${this.cvContent.substring(0, 500)}...`;
  }

  private extractCompanies(): string[] {
    const lines = this.cvContent.split('\n');
    const companies: string[] = [];
    
    // Look for company patterns (usually after job titles or in experience sections)
    for (const line of lines) {
      // Match patterns like "Company Name | Location" or "at Company Name"
      const companyMatch = line.match(/(?:at\s+|@\s+)([A-Z][a-zA-Z\s&.-]+?)(?:\s*\||$|Remote|[A-Z]{2,})/);
      if (companyMatch && companyMatch[1].trim().length > 2) {
        companies.push(companyMatch[1].trim());
      }
    }
    
    return [...new Set(companies)]; // Remove duplicates
  }

  private findSection(lines: string[], keywords: string[]): string[] {
    const relevantLines: string[] = [];
    let inRelevantSection = false;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineLower = line.toLowerCase();
      
      // Check if this line starts a relevant section
      if (keywords.some(keyword => lineLower.includes(keyword))) {
        inRelevantSection = true;
        relevantLines.push(line);
        continue;
      }
      
      // If we're in a relevant section, keep adding lines until we hit another section header
      if (inRelevantSection) {
        if (line.trim() === '' || line.match(/^[A-Z\s]+$/)) {
          // Potential section break
          if (i < lines.length - 1 && lines[i + 1].trim() !== '') {
            break;
          }
        }
        relevantLines.push(line);
      }
    }
    
    return relevantLines;
  }

  private async handleSendEmail(args: any) {
    const { recipient, subject, body } = args;
    
    if (!recipient || !subject || !body) {
      throw new Error('Recipient, subject, and body are required');
    }

    if (!this.config.emailUser || !this.config.emailPassword) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: Email credentials not configured. Please set EMAIL_USER and EMAIL_PASSWORD environment variables.',
          },
        ],
      };
    }

    try {
      const mailOptions = {
        from: this.config.emailUser,
        to: recipient,
        subject: subject,
        text: body,
      };

      await this.transporter.sendMail(mailOptions);
      
      return {
        content: [
          {
            type: 'text',
            text: `Email sent successfully to ${recipient}`,
          },
        ],
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [
          {
            type: 'text',
            text: `Error sending email: ${errorMessage}`,
          },
        ],
      };
    }
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('CV Email MCP server running on stdio');
  }
}

// Start the server
const server = new CVEmailMCPServer();
server.run().catch(console.error);