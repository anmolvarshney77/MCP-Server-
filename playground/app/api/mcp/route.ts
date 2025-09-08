import { NextRequest, NextResponse } from 'next/server'
import { spawn } from 'child_process'
import path from 'path'
import fs from 'fs/promises'
import { writeFile } from 'fs/promises'

interface MCPRequest {
  tool: string
  args: any
}

interface MCPResponse {
  success: boolean
  data?: string
  error?: string
}

// Global server instance to maintain state between requests
let globalServerProcess: any = null
let globalRequestId = 1
let serverInitialized = false

class MCPClient {
  private requestId = globalRequestId

  async callTool(tool: string, args: any): Promise<MCPResponse> {
    try {
      // Start server if not already running
      if (!globalServerProcess || globalServerProcess.killed) {
        await this.startServer()
      }

      // Call the actual tool
      const toolRequest = {
        jsonrpc: '2.0',
        id: this.requestId++,
        method: 'tools/call',
        params: {
          name: tool,
          arguments: args
        }
      }

      globalServerProcess.stdin.write(JSON.stringify(toolRequest) + '\n')
      
      const response = await this.waitForResponse()
      
      // Update global request ID
      globalRequestId = this.requestId
      
      if (response && response.result && response.result.content) {
        return {
          success: true,
          data: response.result.content[0].text
        }
      } else if (response && response.error) {
        return {
          success: false,
          error: response.error.message || 'Unknown error'
        }
      } else {
        return {
          success: false,
          error: 'No response from server'
        }
      }
    } catch (error) {
      // If there's an error, restart the server for the next request
      if (globalServerProcess) {
        globalServerProcess.kill()
        globalServerProcess = null
        serverInitialized = false
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  private async startServer(): Promise<void> {
    const serverPath = path.join(process.cwd(), '..', 'dist', 'index.js')
    
    globalServerProcess = spawn('node', [serverPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      cwd: path.join(process.cwd(), '..')
    })

    // Initialize the server
    const initRequest = {
      jsonrpc: '2.0',
      id: this.requestId++,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'playground-client', version: '1.0.0' }
      }
    }

    globalServerProcess.stdin.write(JSON.stringify(initRequest) + '\n')
    
    // Wait for initialization response
    await this.waitForResponse()
    serverInitialized = true
  }

  private waitForResponse(): Promise<any> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timeout waiting for response'))
      }, 10000)

      let responseBuffer = ''

      const onData = (data: Buffer) => {
        responseBuffer += data.toString()
        const lines = responseBuffer.split('\n')
        responseBuffer = lines.pop() || ''
        
        for (const line of lines) {
          if (line.trim()) {
            try {
              const response = JSON.parse(line)
              if (response.id) {
                clearTimeout(timeout)
                globalServerProcess.stdout.off('data', onData)
                globalServerProcess.stderr.off('data', onError)
                resolve(response)
                return
              }
            } catch (e) {
              // Ignore non-JSON lines
            }
          }
        }
      }

      const onError = (data: Buffer) => {
        const errorMsg = data.toString()
        if (!errorMsg.includes('CV Email MCP server running')) {
          console.error('Server error:', errorMsg)
        }
      }

      globalServerProcess.stdout.on('data', onData)
      globalServerProcess.stderr.on('data', onError)
    })
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || ''
    
    let tool: string
    let args: any

    if (contentType.includes('multipart/form-data')) {
      // Handle file upload
      const formData = await request.formData()
      const file = formData.get('file') as File
      const toolName = formData.get('tool') as string

      if (!file || !toolName) {
        return NextResponse.json(
          { success: false, error: 'File and tool name are required' },
          { status: 400 }
        )
      }

      // Save uploaded file temporarily
      const bytes = await file.arrayBuffer()
      const buffer = Buffer.from(bytes)
      const uploadPath = path.join(process.cwd(), '..', 'temp_uploads')
      
      await fs.mkdir(uploadPath, { recursive: true }).catch(() => {})

      const tempFilePath = path.join(uploadPath, `temp_${Date.now()}_${file.name}`)
      await writeFile(tempFilePath, buffer)

      tool = toolName
      args = { pdf_path: tempFilePath }

      const client = new MCPClient()
      const result = await client.callTool(tool, args)

      // Clean up temp file
      await fs.unlink(tempFilePath).catch(() => {})

      return NextResponse.json(result)
    } else {
      // Handle regular JSON request
      const body: MCPRequest = await request.json()
      tool = body.tool
      args = body.args

      if (!tool) {
        return NextResponse.json(
          { success: false, error: 'Tool name is required' },
          { status: 400 }
        )
      }

      const client = new MCPClient()
      const result = await client.callTool(tool, args)

      return NextResponse.json(result)
    }
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Internal server error' 
      },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({ 
    message: 'MCP API is running',
    availableTools: ['parse_cv', 'ask_cv', 'send_email'],
    serverStatus: globalServerProcess ? 'running' : 'stopped'
  })
}

export async function DELETE() {
  // Cleanup endpoint to restart the server
  if (globalServerProcess) {
    globalServerProcess.kill()
    globalServerProcess = null
    serverInitialized = false
  }
  
  return NextResponse.json({ 
    message: 'Server restarted',
    status: 'success'
  })
}