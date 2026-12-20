import { NextResponse } from 'next/server'
import { authorizedBackendRequest, backendErrorResponse } from '@/lib/server/backend'
import type { CollectionHistory } from '@/lib/types/forecast'

export async function GET() {
  try {
    return NextResponse.json(await authorizedBackendRequest<CollectionHistory>('/loans/treasury-cutoff-forecast/history'))
  } catch (error) {
    return backendErrorResponse(error, 'Unable to load collection history')
  }
}
