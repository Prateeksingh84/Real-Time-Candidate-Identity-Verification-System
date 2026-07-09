/**
 * Custom WebSocket hook for real-time meeting updates.
 * Handles connection, reconnection, and message parsing.
 */

import { useEffect, useRef, useState, useCallback } from 'react'

const WS_RECONNECT_DELAY = 2000
const WS_MAX_RETRIES = 5

export function useWebSocket(meetingId) {
  const [status, setStatus] = useState('idle') // idle | connecting | connected | disconnected | error
  const [lastMessage, setLastMessage] = useState(null)
  const wsRef = useRef(null)
  const retriesRef = useRef(0)
  const reconnectTimerRef = useRef(null)

  const connect = useCallback(() => {
    if (!meetingId) return
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    setStatus('connecting')
    const wsBase = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace('http', 'ws')
    const url = `${wsBase}/ws/${meetingId}`
    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      setStatus('connected')
      retriesRef.current = 0
      console.log(`[Sherlock WS] Connected to meeting ${meetingId}`)
    }

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data)
        if (parsed.type === 'ping') return // Ignore keepalive pings
        setLastMessage(parsed)
      } catch (err) {
        console.warn('[Sherlock WS] Failed to parse message:', err)
      }
    }

    ws.onclose = (event) => {
      setStatus('disconnected')
      wsRef.current = null
      console.log(`[Sherlock WS] Disconnected (code: ${event.code})`)

      // Auto-reconnect with backoff
      if (retriesRef.current < WS_MAX_RETRIES && event.code !== 1000) {
        retriesRef.current++
        const delay = WS_RECONNECT_DELAY * retriesRef.current
        console.log(`[Sherlock WS] Reconnecting in ${delay}ms (attempt ${retriesRef.current})`)
        reconnectTimerRef.current = setTimeout(connect, delay)
      }
    }

    ws.onerror = (err) => {
      setStatus('error')
      console.error('[Sherlock WS] Error:', err)
    }
  }, [meetingId])

  const disconnect = useCallback(() => {
    clearTimeout(reconnectTimerRef.current)
    if (wsRef.current) {
      wsRef.current.close(1000, 'Client disconnecting')
      wsRef.current = null
    }
    setStatus('idle')
    retriesRef.current = WS_MAX_RETRIES // Prevent auto-reconnect
  }, [])

  const sendMessage = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data))
    }
  }, [])

  // Auto-connect when meetingId is set
  useEffect(() => {
    if (meetingId) {
      connect()
    }
    return () => {
      clearTimeout(reconnectTimerRef.current)
    }
  }, [meetingId, connect])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimeout(reconnectTimerRef.current)
      wsRef.current?.close(1000, 'Component unmounted')
    }
  }, [])

  return { status, lastMessage, sendMessage, connect, disconnect }
}
