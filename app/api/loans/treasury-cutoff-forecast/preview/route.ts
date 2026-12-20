import { NextRequest, NextResponse } from 'next/server'
import { authorizedBackendRequest, backendErrorResponse, jsonError } from '@/lib/server/backend'
import { readJsonBody } from '@/lib/server/request'
import type { TreasuryCutoffForecast, TreasuryCutoffPreviewInput } from '@/lib/types/forecast'

export async function POST(request: NextRequest) {
  const body = await readJsonBody<TreasuryCutoffPreviewInput>(request)
  if (!body) return jsonError('Invalid forecast plan', 400)

  try {
    const preview = await authorizedBackendRequest<TreasuryCutoffForecast>('/loans/treasury-cutoff-forecast/preview', {
      method: 'POST',
      body: JSON.stringify(body),
    })
    return NextResponse.json(preview)
  } catch (error) {
    return backendErrorResponse(error, 'Unable to preview forecast')
  }
}
