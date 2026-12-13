'use client'

import GameOver from '@/components/Arcade/GameOver'

/** Standalone GAME OVER page (also reached through the old /PaymentFailed link). */
export default function PaymentFailedPage() {
  return (
    <GameOver
      overlay={false}
      variant="failed"
      onRetry={() => window.location.assign('/subscription')}
      onHome={() => window.location.assign('/')}
    />
  )
}
