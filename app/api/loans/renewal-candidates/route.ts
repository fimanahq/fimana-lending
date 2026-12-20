import { NextRequest, NextResponse } from 'next/server'
import { buildPathWithQuery } from '@/lib/request-query'
import { authorizedBackendRequest, backendErrorResponse } from '@/lib/server/backend'
import type { RenewalCandidatesPage } from '@/lib/types/forecast'

export async function GET(request: NextRequest) {
  try {
    const path = buildPathWithQuery('/loans/renewal-candidates', request.nextUrl.searchParams.toString())
    return NextResponse.json(await authorizedBackendRequest<RenewalCandidatesPage>(path))
  } catch (error) {
    return backendErrorResponse(error, 'Unable to load renewal candidates')
  }
}
