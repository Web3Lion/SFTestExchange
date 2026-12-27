set -e
npx esbuild ${1:-src/chain.js} --bundle --minify --format=iife --platform=browser --target=es2022 --define:global=globalThis --define:process.env.NODE_ENV='"production"' --inject:src/shim.js --alias:@hiero-ledger/sdk=./node_modules/@hiero-ledger/sdk/lib/browser.js --outfile=${2:-build/wallet.js} 2>&1 | tail -30
