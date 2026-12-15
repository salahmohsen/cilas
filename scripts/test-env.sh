# Source only in CI's int and e2e jobs: a disposable Postgres on localhost:5433
# (the address vitest.setup.ts and the seed guards accept) and the local S3
# storage of docker-compose.storage.yml. No .env and no remote credentials.
export DATABASE_URL=postgres://cilas:dev@localhost:5433/cilas_ci
export PAYLOAD_SECRET=disposable-ci-test-secret
export PMOAUTH_TOKEN_PEPPER=disposable-test-pepper-not-a-secret-0000
export R2_BUCKET=cilas-local R2_ACCESS_KEY_ID=ci-test-key R2_SECRET_ACCESS_KEY=ci-test-secret-key
export R2_PRIVATE_BUCKET=cilas-local-private R2_PRIVATE_ACCESS_KEY_ID=ci-test-key R2_PRIVATE_SECRET_ACCESS_KEY=ci-test-secret-key
export R2_ENDPOINT=http://127.0.0.1:19002 R2_PUBLIC_URL=http://127.0.0.1:19002/cilas-local
export R2_REGION=us-east-1
export PRIVATE_SPACES_SEARCH=false PRIVATE_SPACES_SEARCH_KEYS_VERIFIED=false
export TYPESENSE_API_KEY='' NEXT_PUBLIC_TYPESENSE_API_KEY=''
export TYPESENSE_PRIVATE_SEARCH_KEY='' TYPESENSE_PRIVATE_WRITE_KEY=''
export RESEND_API_KEY='' GOOGLE_CLIENT_ID='' GOOGLE_CLIENT_SECRET=''
export TURNSTILE_SECRET_KEY='' NEXT_PUBLIC_TURNSTILE_SITE_KEY='' TMDB_API_READ_TOKEN=''
# The e2e specs wait out the portal's undo window; the e2e build bakes it in.
export NEXT_PUBLIC_PORTAL_UNDO_MS=5000
