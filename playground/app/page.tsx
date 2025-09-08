'use client'

import { useState, useEffect } from 'react'
import { Send, FileText, Mail, MessageCircle, Loader2, Upload, X } from 'lucide-react'
import ChatMessage from '../components/ChatMessage'

interface Message {
  id: string
  type: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface MCPResponse {
  success: boolean
  data?: any
  error?: string
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [isInitialized, setIsInitialized] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [emailForm, setEmailForm] = useState({
    recipient: '',
    subject: '',
    body: ''
  })
  const [showEmailForm, setShowEmailForm] = useState(false)
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [showUploadForm, setShowUploadForm] = useState(false)

  // Initialize welcome message on client side
  useEffect(() => {
    if (!isInitialized) {
      setMessages([{
        id: '1',
        type: 'assistant',
        content: 'Hello! I can help you with your CV and send emails. Try asking me about your experience, skills, or use the quick actions below.',
        timestamp: new Date()
      }])
      setIsInitialized(true)
    }
  }, [isInitialized])

  const addMessage = (content: string, type: 'user' | 'assistant') => {
    const newMessage: Message = {
      id: Date.now().toString(),
      type,
      content,
      timestamp: new Date()
    }
    setMessages(prev => [...prev, newMessage])
  }

  const callMCPServer = async (tool: string, args: any): Promise<MCPResponse> => {
    try {
      let response: Response

      if (args.file && args.file instanceof File) {
        // Handle file upload
        const formData = new FormData()
        formData.append('file', args.file)
        formData.append('tool', 'parse_cv')

        response = await fetch('/api/mcp', {
          method: 'POST',
          body: formData,
        })
      } else {
        // Handle regular JSON request
        response = await fetch('/api/mcp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ tool, args }),
        })
      }

      const result = await response.json()
      return result
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return

    const userMessage = input.trim()
    setInput('')
    addMessage(userMessage, 'user')
    setIsLoading(true)

    try {
      const response = await callMCPServer('ask_cv', { question: userMessage })
      addMessage(response.success ? response.data : `Error: ${response.error}`, 'assistant')
    } catch (error) {
      addMessage('Sorry, I encountered an error processing your request.', 'assistant')
    } finally {
      setIsLoading(false)
    }
  }

  const handleParseCV = async (customFile?: File) => {
    setIsLoading(true)
    const fileName = customFile ? customFile.name : 'resume.pdf'
    addMessage(`Parsing CV: ${fileName}...`, 'user')

    try {
      const args = customFile ? { file: customFile } : {}
      const response = await callMCPServer('parse_cv', args)
      addMessage(response.success ? response.data : `Error: ${response.error}`, 'assistant')
    } catch (error) {
      addMessage('Error parsing CV.', 'assistant')
    } finally {
      setIsLoading(false)
    }
  }

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file && file.type === 'application/pdf') {
      setUploadedFile(file)
      addMessage(`File selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`, 'assistant')
    } else {
      addMessage('Please select a valid PDF file.', 'assistant')
    }
  }

  const handleUploadAndParse = async () => {
    if (uploadedFile) {
      await handleParseCV(uploadedFile)
      setUploadedFile(null)
      setShowUploadForm(false)
    }
  }

  const handleRestartServer = async () => {
    setIsLoading(true)
    addMessage('Restarting server...', 'user')

    try {
      const response = await fetch('/api/mcp', { method: 'DELETE' })
      addMessage(response.ok ? 'Server restarted successfully. You can now parse a new CV.' : 'Failed to restart server.', 'assistant')
    } catch (error) {
      addMessage('Error restarting server.', 'assistant')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSendEmail = async () => {
    if (!emailForm.recipient || !emailForm.subject || !emailForm.body) {
      addMessage('Please fill in all email fields.', 'assistant')
      return
    }

    setIsLoading(true)
    addMessage(`Sending email to ${emailForm.recipient}...`, 'user')

    try {
      const response = await callMCPServer('send_email', emailForm)
      addMessage(response.success ? response.data : `Error: ${response.error}`, 'assistant')
      
      if (response.success) {
        setEmailForm({ recipient: '', subject: '', body: '' })
        setShowEmailForm(false)
      }
    } catch (error) {
      addMessage('Error sending email.', 'assistant')
    } finally {
      setIsLoading(false)
    }
  }

  const quickQuestions = [
    'What is my name?',
    'What role did I have at my last position?',
    'What programming languages do I know?',
    'What are my technical skills?',
    'Where did I study?',
    'What projects have I worked on?',
    'What are my achievements?',
    'How many years of experience do I have?',
    'What frameworks do I work with?',
    'What databases do I know?'
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex flex-col">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm shadow-lg border-b border-slate-200/50 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                MCP Server Playground
              </h1>
              <p className="text-slate-600 text-sm sm:text-base mt-1">
                Intelligent CV analysis and email automation
              </p>
            </div>
            <div className="hidden sm:flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span className="text-sm text-slate-500">Server Active</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 min-h-[calc(100vh-120px)]">

          {/* Chat Area */}
          <div className="xl:col-span-3 bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-slate-200/50 flex flex-col overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200/50 bg-gradient-to-r from-blue-50 to-purple-50">
              <h2 className="text-lg sm:text-xl font-semibold flex items-center gap-3 text-slate-800">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <MessageCircle className="w-5 h-5 text-blue-600" />
                </div>
                Chat with your CV
              </h2>
              <p className="text-sm text-slate-600 mt-2">Ask questions about your experience, skills, and background</p>
            </div>

            {/* Messages */}
            <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 min-h-[400px] max-h-[600px] bg-gradient-to-b from-white to-slate-50/50">
              {messages.length === 0 && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <MessageCircle className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">Start a conversation about your CV</p>
                  </div>
                </div>
              )}
              {messages.map((message) => (
                <ChatMessage key={message.id} message={message} />
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-gradient-to-r from-blue-50 to-blue-100 text-blue-800 px-4 py-3 rounded-2xl flex items-center gap-3 shadow-sm border border-blue-200">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span className="text-sm font-medium">Processing your request...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Input */}
            <div className="p-4 sm:p-6 border-t border-slate-200/50 bg-white">
              <div className="flex gap-3">
                <div className="flex-1 relative">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    placeholder="Ask about your CV... (e.g., 'What is my name?' or 'What skills do I have?')"
                    className="w-full px-4 py-3 pr-12 text-slate-800 placeholder-slate-500 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 text-sm sm:text-base"
                    disabled={isLoading}
                  />
                  <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                    <span className="text-xs text-slate-400">{input.length}/500</span>
                  </div>
                </div>
                <button
                  onClick={handleSendMessage}
                  disabled={isLoading || !input.trim()}
                  className="px-4 sm:px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:transform-none"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="xl:col-span-1 space-y-6">

            {/* Quick Actions */}
            <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-slate-200/50 p-4 sm:p-6">
              <h3 className="text-lg font-semibold mb-6 text-slate-800 flex items-center gap-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                Quick Actions
              </h3>

              <div className="space-y-3">
                <button
                  onClick={() => setShowUploadForm(!showUploadForm)}
                  className="w-full px-4 py-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl hover:from-blue-600 hover:to-blue-700 flex items-center gap-3 justify-center transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 font-medium"
                >
                  <Upload className="w-5 h-5" />
                  Upload & Parse CV
                </button>

                <button
                  onClick={() => setShowEmailForm(!showEmailForm)}
                  className="w-full px-4 py-3 bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-xl hover:from-purple-600 hover:to-purple-700 flex items-center gap-3 justify-center transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 font-medium"
                >
                  <Mail className="w-5 h-5" />
                  Send Email
                </button>

                <button
                  onClick={handleRestartServer}
                  disabled={isLoading}
                  className="w-full px-4 py-3 bg-gradient-to-r from-slate-500 to-slate-600 text-white rounded-xl hover:from-slate-600 hover:to-slate-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-3 justify-center transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:transform-none font-medium"
                >
                  🔄 Restart Server
                </button>
              </div>
            </div>

            {/* Upload Form */}
            {showUploadForm && (
              <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-xl border border-slate-200/50 p-4 sm:p-6 animate-in slide-in-from-top duration-300">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                    <Upload className="w-5 h-5 text-blue-600" />
                    Upload CV
                  </h3>
                  <button
                    onClick={() => {
                      setShowUploadForm(false)
                      setUploadedFile(null)
                    }}
                    className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="border-2 border-dashed border-blue-300 bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-2xl p-8 text-center transition-all duration-200 hover:border-blue-400 hover:bg-blue-100/70">
                    <Upload className="w-12 h-12 mx-auto text-blue-500 mb-4" />
                    <p className="text-sm font-medium text-slate-700 mb-2">
                      Drop your PDF here or click to browse
                    </p>
                    <p className="text-xs text-slate-500 mb-4">
                      Supports PDF files up to 10MB
                    </p>
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={handleFileUpload}
                      className="hidden"
                      id="cv-upload"
                    />
                    <label
                      htmlFor="cv-upload"
                      className="inline-block px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl hover:from-blue-600 hover:to-blue-700 cursor-pointer transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 font-medium"
                    >
                      Choose PDF File
                    </label>
                  </div>

                  {uploadedFile && (
                    <div className="bg-gradient-to-r from-emerald-50 to-emerald-100/50 border border-emerald-200 rounded-2xl p-4 animate-in slide-in-from-bottom duration-300">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="p-2 bg-emerald-100 rounded-lg">
                          <FileText className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="flex-1">
                          <span className="text-sm font-semibold text-emerald-800 block">
                            {uploadedFile.name}
                          </span>
                          <span className="text-xs text-emerald-600">
                            {(uploadedFile.size / 1024).toFixed(1)} KB • PDF Document
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={handleUploadAndParse}
                        disabled={isLoading}
                        className="w-full px-4 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-xl hover:from-emerald-600 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:transform-none font-medium"
                      >
                        {isLoading ? 'Processing...' : 'Parse Uploaded CV'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Email Form */}
            {showEmailForm && (
              <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-xl border border-slate-200/50 p-4 sm:p-6 animate-in slide-in-from-top duration-300">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                    <Mail className="w-5 h-5 text-purple-600" />
                    Send Email
                  </h3>
                  <button
                    onClick={() => setShowEmailForm(false)}
                    className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Recipient</label>
                    <input
                      type="email"
                      placeholder="recipient@example.com"
                      value={emailForm.recipient}
                      onChange={(e) => setEmailForm(prev => ({ ...prev, recipient: e.target.value }))}
                      className="w-full px-4 py-3 text-slate-800 placeholder-slate-500 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Subject</label>
                    <input
                      type="text"
                      placeholder="Email subject"
                      value={emailForm.subject}
                      onChange={(e) => setEmailForm(prev => ({ ...prev, subject: e.target.value }))}
                      className="w-full px-4 py-3 text-slate-800 placeholder-slate-500 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Message</label>
                    <textarea
                      placeholder="Write your email message here..."
                      value={emailForm.body}
                      onChange={(e) => setEmailForm(prev => ({ ...prev, body: e.target.value }))}
                      rows={4}
                      className="w-full px-4 py-3 text-slate-800 placeholder-slate-500 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200 resize-none"
                    />
                  </div>
                  <button
                    onClick={handleSendEmail}
                    disabled={isLoading || !emailForm.recipient || !emailForm.subject || !emailForm.body}
                    className="w-full px-4 py-3 bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-xl hover:from-purple-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:transform-none font-medium"
                  >
                    {isLoading ? 'Sending...' : 'Send Email'}
                  </button>
                </div>
              </div>
            )}

            {/* Quick Questions */}
            <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-slate-200/50 p-4 sm:p-6">
              <h3 className="text-lg font-semibold mb-6 text-slate-800 flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                Sample Questions
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {quickQuestions.map((question, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setInput(question)
                      handleSendMessage()
                    }}
                    disabled={isLoading}
                    className="w-full text-left px-4 py-3 text-sm text-slate-700 bg-gradient-to-r from-slate-50 to-slate-100 hover:from-blue-50 hover:to-blue-100 hover:text-blue-800 rounded-xl disabled:opacity-50 transition-all duration-200 border border-slate-200 hover:border-blue-300 hover:shadow-md transform hover:scale-[1.02] disabled:transform-none"
                  >
                    <span className="font-medium">💬</span> {question}
                  </button>
                ))}
              </div>
            </div>

            {/* Instructions */}
            <div className="bg-gradient-to-br from-slate-50 to-slate-100/50 rounded-2xl shadow-lg border border-slate-200/50 p-4 sm:p-6">
              <h3 className="text-lg font-semibold mb-4 text-slate-800 flex items-center gap-2">
                <div className="w-2 h-2 bg-amber-500 rounded-full"></div>
                Quick Guide
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3 p-3 bg-white/70 rounded-xl border border-slate-200/50">
                  <div className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-bold">1</div>
                  <span className="text-slate-700 font-medium">Upload your PDF resume or use sample questions</span>
                </div>
                <div className="flex items-start gap-3 p-3 bg-white/70 rounded-xl border border-slate-200/50">
                  <div className="flex-shrink-0 w-6 h-6 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-xs font-bold">2</div>
                  <span className="text-slate-700 font-medium">Ask questions about experience, skills, or education</span>
                </div>
                <div className="flex items-start gap-3 p-3 bg-white/70 rounded-xl border border-slate-200/50">
                  <div className="flex-shrink-0 w-6 h-6 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center text-xs font-bold">3</div>
                  <span className="text-slate-700 font-medium">Send emails through the integrated SMTP server</span>
                </div>
                <div className="flex items-start gap-3 p-3 bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-200/50">
                  <div className="flex-shrink-0 text-lg">💡</div>
                  <span className="text-slate-700 font-medium text-xs">Server maintains CV context between questions. Restart to clear memory.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}