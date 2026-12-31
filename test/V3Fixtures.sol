// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {V3PositionVault, IPancakePositions, IERC721Receiver} from "../V3PositionVault.sol";

contract TestCoin is ERC20 {
    constructor() ERC20("Test", "T") {}
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

contract TestFactory {
    mapping(address => mapping(address => mapping(uint24 => address))) public getPool;
    function set(address a, address b, uint24 fee, address pool) external { getPool[a][b][fee] = pool; }
}

contract TestManager is ERC721 {
    address public factory;
    address public deployer;
    mapping(uint256 => IPancakePositions.Position) private records;
    enum Mode { Normal, SkipHook, NoTransfer, WrongId, Twice, FailCollect, WrongOperator, WrongFrom }
    Mode public mode;

    constructor() ERC721("Test", "NFT") {}
    function configure(address f, address d) external { factory = f; deployer = d; }
    function setMode(Mode m) external { mode = m; }
    function issue(address to, uint256 id, address a, address b, uint24 fee, uint128 liquidity) external {
        _mint(to, id);
        IPancakePositions.Position storage p = records[id];
        p.token0 = a;
        p.token1 = b;
        p.fee = fee;
        p.tickLower = -100;
        p.tickUpper = 100;
        p.liquidity = liquidity;
        p.tokensOwed0 = 11;
        p.tokensOwed1 = 17;
    }
    function positions(uint256 id) external view returns (IPancakePositions.Position memory) {
        return records[id];
    }
    function collect(IPancakePositions.CollectParams calldata q) external returns (uint256, uint256) {
        require(mode != Mode.FailCollect, "collection failed");
        require(ownerOf(q.tokenId) == msg.sender);
        require(q.amount0Max == type(uint128).max && q.amount1Max == type(uint128).max);
        IPancakePositions.Position storage p = records[q.tokenId];
        (uint128 x, uint128 y) = (p.tokensOwed0, p.tokensOwed1);
        p.tokensOwed0 = 0;
        p.tokensOwed1 = 0;
        TestCoin(p.token0).mint(q.recipient, x);
        TestCoin(p.token1).mint(q.recipient, y);
        return (x, y);
    }
    function safeTransferFrom(address from, address to, uint256 id, bytes memory data) public override {
        if (mode == Mode.SkipHook) return transferFrom(from, to, id);
        if (mode == Mode.NoTransfer) {
            IERC721Receiver(to).onERC721Received(msg.sender, from, id, data);
            return;
        }
        if (mode == Mode.WrongId || mode == Mode.WrongOperator || mode == Mode.WrongFrom) {
            IERC721Receiver(to).onERC721Received(
                mode == Mode.WrongOperator ? from : msg.sender,
                mode == Mode.WrongFrom ? msg.sender : from, mode == Mode.WrongId ? id + 1 : id, data
            );
            return;
        }
        super.safeTransferFrom(from, to, id, data);
        if (mode == Mode.Twice) IERC721Receiver(to).onERC721Received(msg.sender, from, id, data);
    }
}

contract TestReceiver is IERC721Receiver {
    bool public blocked;
    function onERC721Received(address operator, address, uint256 id, bytes calldata) external returns (bytes4) {
        V3PositionVault vault = V3PositionVault(operator);
        require(vault.depositorOf(id) == address(0));
        // This receiver now owns the NFT and could redeposit it without a guard.
        IPancakePositions(msg.sender).approve(operator, id);
        try vault.deposit(id) { revert("nested deposit"); }
        catch (bytes memory reason) {
            blocked = bytes4(reason) == bytes4(keccak256("ReentrancyGuardReentrantCall()"));
        }
        IPancakePositions(msg.sender).approve(address(0), id);
        return this.onERC721Received.selector;
    }
}
