// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";

// One immutable ExchangeV2 LP asset. No manager, locks, reward promises or rescue keys.
contract LPVault is ERC4626 {
    constructor(IERC20 lp) ERC20("ANTVERSE LP Vault", "avLP") ERC4626(lp) {
        require(address(lp).code.length > 0 && decimals()==24,"LP precision");
    }
    function _decimalsOffset() internal pure override returns(uint8){return 6;}
    function _deposit(address sender,address receiver,uint256 assets,uint256 shares) internal override {
        require(shares>0 && receiver!=address(this),"invalid shares");
        super._deposit(sender,receiver,assets,shares);
    }
    function enter(uint256 assets,uint256 minShares) external returns(uint256 shares){
        shares=deposit(assets,msg.sender);
        require(shares>=minShares && minShares>0,"minimum");
    }
    function exit(uint256 shares,uint256 minAssets) external returns(uint256 assets){
        assets=redeem(shares,msg.sender,msg.sender);
        require(assets>=minAssets && minAssets>0,"minimum");
    }
}
