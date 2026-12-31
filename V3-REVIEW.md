# ANTVERSE | PancakeSwap V3 position custody

**Decision requested** — Approve a code-only change for a separate, optional NFT escrow. Leave direct wallet management as the default. No release, UI activation, registry change or migration is included.

Reviewed on 1 January 2027 against [6c3bb3b, 22 December 2026](https://github.com/beautifullminds/Antverse-Cross-Chain/commit/6c3bb3bcb956501d8abd281a58eca8bdbd78675a). This is an engineering review and an unaudited prototype. If the goal is simply to earn pool trading fees, the existing wallet flow already provides that capability. Escrow adds contract risk and no incremental return.

## What the existing code does

| File at the reviewed revision | Consequence |
| --- | --- |
| [ExchangeV2.sol, lines 10–50](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/ExchangeV2.sol#L10-L50) | Adding assets mints fungible ERC-20 LP units for one fixed pair. |
| [LPVault.sol, lines 5–23](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/LPVault.sol#L5-L23) | One immutable ERC-20 asset backs ERC-4626 shares. The six-decimal offset yields 24-decimal avLP for an 18-decimal asset. The constructor checks code and precision. Authenticity still depends on independent pool verification. Only the convenience methods enforce user minimums. |
| [app.js, lines 82–94](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/app.js#L82-L94) and [586–611](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/app.js#L586-L611) | On live BNB with no local pair, Liquidity opens PancakeSwap. Vault expects fungible LP balances, asset matching, previews and minimums. An NFT ID cannot serve as a deposit amount. |
| [mainnet.mjs, lines 74–148](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/mainnet.mjs#L74-L148) | The manager mints to the wallet. Inspection, collection and full removal require wallet ownership and the expected pair and tier. Removal simulates the decrease and combines it with collection. Escrowed IDs will fail the wallet check until returned. |
| [publish.mjs](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/publish.mjs#L8-L23) and [preflight.mjs](https://github.com/beautifullminds/Antverse-Cross-Chain/blob/6c3bb3bcb956501d8abd281a58eca8bdbd78675a/preflight.mjs#L30-L48) | The static registry excludes chain 56. The destination lpVault check assumes asset() and 24 decimals. A future BNB integration needs a separate configuration and verification path. Keep the bridge Vault, Rewards and LPVault independent. |

## Architecture comparison

| Option | Claim and exit | Key trade-off |
| --- | --- | --- |
| Direct wallet management | Wallet holds the original NFT and calls the manager | Fewest dependencies. Keep as default if custody has no separate purpose. |
| **One depositor per NFT** | Original depositor can collect or retrieve that exact ID | Preserves ranges and accrued amounts without pricing. Adds escrow and receiver risk. Proposed here. |
| Transferable ERC-721 receipt | Current receipt holder burns it to recover the original position | Useful for transferable claims. Requires atomic mint and burn, fee entitlement on transfer, and more approval checks. |
| Pooled V3 strategy | Fungible shares redeem against managed assets across one or more ranges | A different product. Needs fair valuation, fee and idle-balance accounting, share rounding, slippage limits, exit liquidity and controls over rebalancing. ERC-4626 requires a single ERC-20 accounting asset. |

Two positions of equal liquidity can have different ranges, inventories and fees. Neither NFT count nor raw liquidity units establish equal value. A fungible wrapper needs an explicit economic design before avLP-style accounting is appropriate.

## Proposed contract and operating rules

The constructor takes no parameters. It requires chain ID 56, contract code at the manager, factory, pool and token addresses, the expected manager factory and deployer, and an exact factory pool lookup. Constants match the reviewed application and [PancakeSwap's address list](https://developer.pancakeswap.finance/contracts/v3/addresses). This does not authenticate live bytecode.

| Binding | Value |
| --- | --- |
| Manager | `0x46A15B0b27311cedF172AB29E4f4766fbE7F4364` |
| Factory | `0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865` |
| Pool deployer | `0x41ff9AA7e16B8B1a8a8dc4f0eFacd93D02d071c9` |
| USDT, token0 | `0x55d398326f99059fF775485246999027B3197955` |
| ANTv, token1 | `0xf9FA938a18D73246298ef99C7d6D75DCA7Eb2A48` |
| Pool, tier 100 (0.01%) | `0x747b21A218382Eae91d7479e51093a5a49ccC3Dd` |

1. **Deposit** — Approve the vault for one ID, then call `deposit(tokenId)` as its owner. Revoke an unused approval if the deposit fails. The vault requires nonzero liquidity and the exact ordered pair and fee. Full and custom ranges qualify, including out-of-range positions. The callback verifies the manager, operator, sender, ID and empty data. A single-use pending record and an ownership check precede credit.
2. **Collect** — Only the recorded depositor may call `collect(tokenId)`. The manager sends both tokens directly to that address. Amounts may include previously removed principal. Events report manager returns. The vault never treats them as guaranteed yield.
3. **Withdraw** — Only the depositor may call `withdraw(tokenId, recipient)`. Default a future UI to the depositor. A different recipient receives the entire position and any outstanding amounts. The vault deletes the claim before safe transfer and confirms final ownership. Failure restores the claim. No collection, swap, oracle, administrator or cooldown can gate this exit. To remove liquidity, first return the NFT to the wallet and use the existing Liquidity flow.

**Never transfer or mint directly to the vault.** Unsolicited safe transfers revert. Plain transferFrom and non-safe mints bypass the receiver hook and can leave assets permanently uncredited. There is no rescue key. A depositor who loses access cannot recover via an administrator. No share issuance, arbitrary calls, operator approvals, farming, leverage, liquidity management, upgrades or pause role are included. The manager can allow third parties to add liquidity at their own expense. Deposited liquidity in the event is a snapshot.

## Verification and reproduction

In a disposable checkout of the reviewed commit, inspect the patch and apply locally. No deployment step is needed. Use Node 24 on Linux. The existing lockfile and production dependencies are unchanged.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run test:v3
npm test
npm run artifacts
```

The standard suite uses the repository compiler, OpenZeppelin and an isolated loopback Anvil instance. Test contracts compile separately. The local chain uses ID 56 for the V3 tests. Other suites use their existing test IDs.

| Completed check | Observed result |
| --- | --- |
| Original suite plus six V3 groups | Passed. Includes ERC-4626 regression, Circle mocks, exchange, bridge, rewards, marketplace and seven local destination IDs. |
| V3 guards and accounting | Passed. Wrong bindings, bad pair or tier, zero liquidity, missing approval, non-owner, unsolicited and malformed callbacks, independent depositors, payouts, receiver rollback, re-entry, duplicate exit, collection failure and raw transfer behavior. |
| Protocol integration | Passed for ticks ±887272 and ±100. Verified CREATE2 pool address, mint, partial reduction, deposit, collection of prior principal plus fee growth, second collection, intact withdrawal and subsequent collection by the new owner. |
| Build comparison | All nine existing ABIs and creation bytecodes matched the baseline. The only new exported artifact was V3PositionVault. |

### Optional protocol test

This separate test uses the pinned [PancakeSwap manager source](https://github.com/pancakeswap/pancake-v3-contracts/blob/986847948755cba528324d41be19480731c36c2a/projects/v3-periphery/contracts/NonfungiblePositionManager.sol), a separate Solidity 0.7.6 compiler and published pool creation bytecode. The harness checks the manager file digest and pool bytecode hash. Run from the project root with internet access for dependency retrieval.

```sh
fixture="$(mktemp -d)"
npm install --prefix "$fixture" --ignore-scripts --no-audit --no-fund --save-exact \
  solc@0.7.6 @openzeppelin/contracts@3.4.2 @pancakeswap/v3-core@1.0.2 @pancakeswap/v3-periphery@1.0.3
curl -fsSL https://raw.githubusercontent.com/pancakeswap/pancake-v3-contracts/986847948755cba528324d41be19480731c36c2a/projects/v3-periphery/contracts/NonfungiblePositionManager.sol -o "$fixture/Manager.sol"
node test/v3-pancake.mjs "$fixture"
```

The test installs locally compiled manager runtime and initial counter slots at the application address on a fresh Anvil instance. Factory, pool deployer and tokens are fixtures. Local token donations drive fee accounting. The test does not use a BSC fork or reproduce live token behavior, liquidity, permissions, wallet UX or deployed code identity.

## Before any release

- Independently verify the current chain, manager, factory, deployer, token addresses and behavior, decimals, pool identity and runtime code. Repeat on a pinned BSC fork with realistic balances, failed transfers, out-of-range positions and smart wallets. Obtain independent contract review.
- Plan a separate BNB custody view with its own verified address, bytecode and constants. Show depositor and manager ownership separately. Retain access to withdrawal when fee collection or price reads fail. Simulate each transaction and recheck account and chain. Explain irrevocable recipient choice and raw transfer loss before approval.
- Seek separate deployment approval with the reviewed bytecode, target chain and signer. No production address, migration or public transaction is part of this proposal.

References include [ERC-4626](https://eips.ethereum.org/EIPS/eip-4626) and [ERC-721](https://eips.ethereum.org/EIPS/eip-721).
