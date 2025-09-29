import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, log } = hre.deployments;

  const deployed = await deploy("PrivateLoan", { from: deployer, log: true });
  log(`PrivateLoan contract deployed at ${deployed.address}`);
};
export default func;
func.id = "deploy_private_loan";
func.tags = ["PrivateLoan"];


