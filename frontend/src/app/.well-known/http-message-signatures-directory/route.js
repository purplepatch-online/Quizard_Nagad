export const dynamic = 'force-static';

// HTTP Message Signatures key directory (Web Bot Auth / RFC 9421) — a JWKS of the
// PUBLIC keys this origin would use to sign outbound HTTP requests, so verifiers
// can authenticate them.
//
// NOTE: This is a published identity/key only. quizard.live does not yet sign
// outbound requests with it; the matching private key is held out-of-band (not
// in this repo). Rotate by replacing the JWK below and the stored private key.
const DIRECTORY = {
  keys: [
    {
      kty: 'OKP',
      crv: 'Ed25519',
      x: 'qHDuKOmanUrDRBmKpsG7AE9C302Vyq_qieqNqTnnJxc',
      kid: '-QuBLuI8kC5cnm99f5x47QNfg0LJaVFVjTRPtbD4ThU',
      use: 'sig',
      alg: 'EdDSA',
    },
  ],
};

export async function GET() {
  return new Response(JSON.stringify(DIRECTORY, null, 2), {
    headers: {
      'Content-Type': 'application/http-message-signatures-directory',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
