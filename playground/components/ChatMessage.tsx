'use client'

import { useState, useEffect } from 'react'

interface ChatMessageProps {
  message: {
    id: string
    type: 'user' | 'assistant'
    content: string
    timestamp: Date
  }
}

export default function ChatMessage({ message }: ChatMessageProps) {
  const [timeString, setTimeString] = useState('')

  useEffect(() => {
    // Set timestamp on client side to avoid hydration mismatch
    setTimeString(message.timestamp.toLocaleTimeString())
  }, [message.timestamp])

  return (
    <div
      className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'} mb-4`}
    >
      <div className={`flex items-start gap-3 max-w-[85%] ${message.type === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
        {/* Avatar */}
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
          message.type === 'user' 
            ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white' 
            : 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white'
        }`}>
          {message.type === 'user' ? '👤' : '🤖'}
        </div>
        
        {/* Message Bubble */}
        <div
          className={`px-4 py-3 rounded-2xl shadow-sm border ${
            message.type === 'user'
              ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white border-blue-300'
              : 'bg-white text-slate-800 border-slate-200'
          } ${message.type === 'user' ? 'rounded-br-md' : 'rounded-bl-md'}`}
        >
          <p className="text-sm sm:text-base whitespace-pre-wrap leading-relaxed font-medium">
            {message.content}
          </p>
          {timeString && (
            <p className={`text-xs mt-2 ${
              message.type === 'user' ? 'text-blue-100' : 'text-slate-500'
            }`}>
              {timeString}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}