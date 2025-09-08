#!/usr/bin/env node

import { spawn } from 'child_process';

class MCPDemo {
    constructor() {
        this.requestId = 1;
        this.serverProcess = null;
    }

    async startServer() {
        console.log('🚀 Starting CV Email MCP Server Demo...\n');

        this.serverProcess = spawn('node', ['dist/index.js'], {
            stdio: ['pipe', 'pipe', 'inherit']
        });

        const initRequest = {
            jsonrpc: '2.0',
            id: this.requestId++,
            method: 'initialize',
            params: {
                protocolVersion: '2024-11-05',
                capabilities: {},
                clientInfo: { name: 'demo-client', version: '1.0.0' }
            }
        };

        this.serverProcess.stdin.write(JSON.stringify(initRequest) + '\n');
        await this.waitForResponse();
    }

    async sendRequest(method, params = {}) {
        const request = {
            jsonrpc: '2.0',
            id: this.requestId++,
            method,
            params
        };

        this.serverProcess.stdin.write(JSON.stringify(request) + '\n');
        return await this.waitForResponse();
    }

    async waitForResponse() {
        return new Promise((resolve) => {
            const timeout = setTimeout(() => resolve(null), 5000);
            const onData = (data) => {
                const lines = data.toString().split('\n');
                for (const line of lines) {
                    if (line.trim()) {
                        try {
                            const response = JSON.parse(line);
                            if (response.id) {
                                clearTimeout(timeout);
                                this.serverProcess.stdout.off('data', onData);
                                resolve(response);
                                return;
                            }
                        } catch (e) { }
                    }
                }
            };
            this.serverProcess.stdout.on('data', onData);
        });
    }

    async demo() {
        try {
            await this.startServer();

            console.log('🎯 CV EMAIL MCP SERVER DEMO');
            console.log('='.repeat(50));

            // Parse CV
            console.log('\n📄 Parsing CV...');
            const parseResponse = await this.sendRequest('tools/call', {
                name: 'parse_cv',
                arguments: {}
            });
            if (parseResponse?.result) {
                console.log(`✅ ${parseResponse.result.content[0].text}`);
            }

            // Test CV questions
            console.log('\n❓ Testing CV Questions:');
            const questions = [
                'What is my name?',
                'What role did I have at my last position?',
                'What programming languages do I know?',
                'What are my technical skills?',
                'Where did I study?'
            ];

            for (const question of questions) {
                console.log(`\n   Q: ${question}`);
                const response = await this.sendRequest('tools/call', {
                    name: 'ask_cv',
                    arguments: { question }
                });
                if (response?.result) {
                    const answer = response.result.content[0].text;
                    console.log(`   A: ${answer.substring(0, 120)}${answer.length > 120 ? '...' : ''}`);
                }
            }

            console.log('\n' + '='.repeat(50));
            console.log('✅ Demo completed! Server ready for Kiro integration.');

        } catch (error) {
            console.error('❌ Demo error:', error);
        } finally {
            if (this.serverProcess) {
                this.serverProcess.kill();
            }
        }
    }
}

const demo = new MCPDemo();
demo.demo();