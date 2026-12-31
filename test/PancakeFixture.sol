// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestCoin} from "./V3Fixtures.sol";

interface ITestPool {
    function flash(address recipient, uint256 amount0, uint256 amount1, bytes calldata data) external;
}

// Test-only CREATE2 deployer for the published PancakeV3Pool creation bytecode.
contract TestPoolDeployer {
    address private factory;
    address private token0;
    address private token1;

    function parameters() external view returns (address, address, address, uint24, int24) {
        return (factory, token0, token1, 100, 1);
    }

    function create(bytes memory code, address f, address a, address b) external returns (address pool) {
        factory = f;
        token0 = a;
        token1 = b;
        bytes32 salt = keccak256(abi.encode(a, b, uint24(100)));
        assembly { pool := create2(0, add(code, 32), mload(code), salt) }
        require(pool != address(0));
    }

    // Feed both sides of the pool's fee-growth accounting with local test tokens.
    function donate(ITestPool pool) external { pool.flash(address(this), 0, 0, ""); }
    function pancakeV3FlashCallback(uint256, uint256, bytes calldata) external {
        TestCoin(token0).mint(msg.sender, 1e12);
        TestCoin(token1).mint(msg.sender, 2e12);
    }
}
