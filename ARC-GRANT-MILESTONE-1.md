# Arc grant milestone 1 — isolated pilot

Status: local functional checks passed and Arc testnet RPC connectivity verified. This is **not** a deployed marketplace, completed grant milestone or independent audit.

The proposal title states testnet while the description states mainnet. Build against testnet until the grant team confirms the intended scope. No production contracts, token supply, liquidity, site settings or private Circle APIs are modified.

## Reproduce

From repository root use Node 24, `npm ci`, then:

- `node arc-milestone.mjs check` verifies Arc testnet chain ID 5042002 and the six-decimal USDC ERC-20 interface at 0x3600000000000000000000000000000000000000. Native gas uses 18-decimal precision.
- `node arc-milestone.mjs local-test` starts isolated Anvil on port 18546. It uses the existing Marketplace.sol and test ERC-20.
- `npx --no-install esbuild arc-milestone-ui.mjs --bundle --format=esm --outfile=arc-milestone-ui.bundle.js`; serve the files on a local HTTP server and open arc-milestone-ui.html. Use the verified deployment address only.

Test result: 5 simulated creator payees, 10 local listings, 10 confirmed local purchases; assertions for payment, ownership, URI, purchase events, unauthorized listing, expiry, wrong price, missing allowance and sold-out inventory passed. The live Arc RPC check reported chain 5042002 and six decimals. Browser bundle built; wallet UI not yet tested end-to-end.

## Testnet pilot steps

Use a dedicated disposable testnet-only operator wallet. Keep keys outside git; no production keys. Request free test USDC at https://faucet.circle.com/ (Arc Testnet). Set ARC_TESTNET_ONLY=yes and ARC_TESTNET_KEY via local secret injection, never in chat or shell history.

1. `node arc-milestone.mjs deploy` creates an isolated copy of the existing Marketplace contract and prints the deploy transaction and address.
2. Recruit five genuine consenting creators, record their public testnet addresses, obtain two authorized asset titles per creator and confirm artwork/metadata rights. The current marketplace is administrator-curated (not permissionless): list each creator's two approved editions on their behalf. `node arc-milestone.mjs list MARKET CREATOR "TITLE" 0.1` creates one test edition and prints receipt. The price is a test assumption, capped at 1 test USDC. The CLI metadata is a minimal pilot placeholder, not final marketplace artwork.
3. Have actual participants connect distinct buyer wallets and purchase ten listings using the standalone UI, or with their own dedicated testnet keys use `node arc-milestone.mjs buy MARKET ITEM`. Checkout checks network, exact amount, seller, inventory, expiry and mint receipt.
4. Record the actual deployment, each listing and each purchase transaction. Count distinct actual creators and confirmed purchase events, not wallet fixtures, not duplicate submissions. Testnet purchases are not revenue.
5. Complete independent security review, remediate findings and obtain explicit mainnet scope approval before production launch. Do not reuse pilot keys, metadata or contract deployment for mainnet. Do not submit a duplicate grant application.

## Evidence ledger (pending actual pilot)

| Metric | Local fixture | Actual testnet |
|---|---:|---:|
| Creator payees | 5 simulated | 0 verified |
| Listings | 10 | 0 verified |
| USDC checkout/purchases | 10 mock payments | 0 verified |
| Contract deployment | Anvil only | Pending |
| Independent security review | Not performed | Pending |

Evidence required: consent-based creator roster, listing IDs and transaction URLs, buyer/purchase transaction and NFT IDs, testnet contract address, code review findings, pilot summary and screenshots. Explorer: https://explorer.testnet.arc.io/.

Official references: https://docs.arc.io/arc/references/rpc-endpoints and https://docs.arc.io/arc/references/contract-addresses.
