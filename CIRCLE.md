# Circle and Arc operator guide

This is a loopback workstation. Real funds can move only in mainnet mode with wallet authorization or through an external provider. The public network checks below do not deploy anything.

## Verify the integration

Use Node 24, npm ci and npm test. Run npm run check-arc to check network ID 5042, current block, gas price, ERC-20 precision and the expected CREATE2 proxy runtime against Arc's primary RPC. The RPC is public. The proxy check does not verify your operator multisig, inventory, liquidity or deployment inputs.

Run npm start and open http://127.0.0.1:8787. Circle → Load vaults and loans and Bridge → Check USDC fees are live read-only lookups, including in demo mode. Mainnet demo data is separate from simulated pool balances. The browser test uses Playwright. The test suite uses simulated credentials and does not require a real API key.

## Configure private access

Use your host's secrets manager or inject environment variables directly into the relevant process. Do not commit credentials, display them in browser code or share API responses in support messages. Restart after changing settings.

| Variable | Purpose |
| --- | --- |
| CIRCLE_API_KEY | Restricted Circle Developer key for the specific reads you need. Use a separate credential in the private operator process. |
| CIRCLE_MINT_API_KEY | Optional separate business account credential for Mint balance and notification subscription reads, subject to eligibility |
| CIRCLE_ONRAMP_KEY | Dedicated Onramp key, falling back to CIRCLE_API_KEY |
| ARC_ONRAMP_WALLET | One operator-approved Arc receiving address for this single-user workstation. Leave unset to disable session creation. |
| CIRCLE_REFERRER_DOMAIN | Provider-approved bare hostname for payment methods requiring referrer validation |
| CIRCLE_ARC_WALLET_ID | Circle developer-controlled Arc wallet ID for the estimate command |
| CIRCLE_ENTITY_SECRET | Private operator process only. Use the registered secret in the same Circle environment. The browser server does not need it. |
| ENABLE_MAINNET | Set to yes only for an intentional live session. The default creates a local chain. |

Run npm run check-circle for a per-resource status summary. The Circle tab shows the same redacted summary. An accessible read does not prove signing permission, sponsorship or Mint eligibility. HTTP errors can indicate missing query parameters, access restrictions or unsupported credentials. Check Circle API logs.

The local CLI returns sensitive account details to the terminal for individual reads only. Run node circle.mjs followed by one resource from the table. These are first-page queries.

| Resources | Additional argument |
| --- | --- |
| wallets, walletSets, transactions, contracts, monitors, events, tokens, entity, scope | None |
| wallet, balances, nfts, transaction, contract, token, monitor | One resource UUID |
| mint-balances, mint-subscriptions | None |

The server-only operator.mjs exports Circle Wallets and Contracts SDK clients for private workflows. Run node operator.mjs token or node operator.mjs collection with a reviewed plan.json to estimate a CREATE2 call from a live ARC wallet. This does not sign or submit it. No HTTP route exposes the operator or accepts arbitrary calldata. Direct SDK writes, webhooks, Gas Station policies, address screening, payouts and automatic order execution are outside this release.

## Fund and use Arc

1. Select Circle → Connect Arc Mainnet. Confirm the network in the wallet. The app offers to add the network if missing. Native USDC uses 18 decimals and its ERC-20 interface uses 6. These represent one balance. Keep USDC available for fees.
2. Buy USDC on Arc opens a hosted widget for the configured address. The host requests an Arc USDC session and limits session creation to that address. Verify the destination and network shown by the provider. The local server cannot establish production domain eligibility. Payment methods may require an approved HTTPS host. Arc Portal is available when embedded checkout is disabled.
3. Deposit notifications are informational. Independently verify settlement before a separate ANTVERSE swap. A live funded pool is required. No automatic trade or merchant credit is issued.
4. Send USDC or EURC or review an Arc exchange estimate. Review amounts and wallet prompts. Gateway balances are separate from wallet balances. Earn and Borrow screens discover markets and show positions where supported. They do not open loans or deposit customer funds. Listings do not imply ANTVERSE is accepted collateral.
5. Bridge supports USDC through Bridge Kit. Fee lookup uses CCTP domains from the SDK. Track attestation takes the source EVM burn hash. Attestation alone does not confirm destination minting. Browser connectivity, supported routes, provider approvals and gas still apply.

For a multi-user site, replace the single-address workstation policy with authenticated sessions, verified wallet ownership, per-user authorization, rate limiting and settlement reconciliation. Keep the workstation private. Do not expose the demo RPC to a public host.

## References

- [Arc RPC and chain parameters](https://docs.arc.io/arc/references/rpc-endpoints)
- [Arc contract registry](https://docs.arc.io/arc/references/contract-addresses)
- [App Kit](https://docs.arc.io/app-kit)
- [Onramp integration](https://docs.arc.io/app-kit/quickstarts/onramp-embed-widget)
- [Onramp hosting requirements](https://docs.arc.io/app-kit/references/onramp-hosting-requirements)
