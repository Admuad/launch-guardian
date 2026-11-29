import { createWalletClient, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia, type Chain } from "viem/chains";
import { guardedVaultAbi, publicClient, readPaused } from "./chain.ts";
import type { PauseResponder } from "./responder.ts";
import type { WatchJob } from "./types.ts";

export class ViemResponder implements PauseResponder {
  rpcUrl: string;
  privateKey: Hex;
  chain: Chain;

  constructor(rpcUrl: string, privateKey: Hex, chain: Chain = sepolia) {
    this.rpcUrl = rpcUrl;
    this.privateKey = privateKey;
    this.chain = chain;
  }

  async sendPause(job: WatchJob): Promise<string> {
    const account = privateKeyToAccount(this.privateKey);
    const wallet = createWalletClient({ account, chain: this.chain, transport: http(this.rpcUrl) });
    const hash = await wallet.writeContract({
      address: job.contractAddress as Address,
      abi: guardedVaultAbi,
      functionName: "pause",
    });
    await publicClient(this.rpcUrl).waitForTransactionReceipt({ hash });
    return hash;
  }

  async readPaused(job: WatchJob): Promise<boolean> {
    return readPaused(this.rpcUrl, job.contractAddress as Address);
  }
}
