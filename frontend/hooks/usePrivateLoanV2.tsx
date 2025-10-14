"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FhevmInstance } from "@/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";
import { PrivateLoanAddresses } from "@/abi/PrivateLoanAddresses";
import { PrivateLoanABI } from "@/abi/PrivateLoanABI";

type LoanHandles = {
  principal: string;
  aprBps: string;
  dueDate: string;
  paidAmount: string;
};

type LoanDecrypted = {
  principal?: bigint;
  aprBps?: bigint;
  dueDate?: bigint; // seconds since epoch
  paidAmount?: bigint;
};

type PrivateLoanInfoType = {
  abi: typeof PrivateLoanABI.abi;
  address?: `0x${string}`;
  chainId?: number;
  chainName?: string;
};

function getPrivateLoanByChainId(chainId: number | undefined): PrivateLoanInfoType {
  if (!chainId) return { abi: PrivateLoanABI.abi };
  const entry = PrivateLoanAddresses[chainId.toString() as keyof typeof PrivateLoanAddresses];
  if (!entry || ("address" in entry && (entry as any).address === ethers.ZeroAddress)) return { abi: PrivateLoanABI.abi, chainId };
  return { address: (entry as any)?.address as `0x${string}` | undefined, chainId: (entry as any)?.chainId ?? chainId, chainName: (entry as any)?.chainName, abi: PrivateLoanABI.abi };
}

export const usePrivateLoanV2 = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: React.RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: React.RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
}) => {
  const { instance, fhevmDecryptionSignatureStorage, chainId, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner } = parameters;

  const [loansCount, setLoansCount] = useState<number | undefined>(undefined);
  const [borrowerLoans, setBorrowerLoans] = useState<number[] | undefined>(undefined);
  const [lenderLoans, setLenderLoans] = useState<number[] | undefined>(undefined);
  const [currentLoanId, setCurrentLoanId] = useState<number | undefined>(undefined);
  const [currentLoanHandles, setCurrentLoanHandles] = useState<LoanHandles | undefined>(undefined);
  const [currentLoanClear, setCurrentLoanClear] = useState<LoanDecrypted | undefined>(undefined);
  const [currentLoanMeta, setCurrentLoanMeta] = useState<{
    borrower: string;
    lender: string;
    createdAt: number;
    status: number;
    borrowerSigned: boolean;
    lenderSigned: boolean;
  } | undefined>(undefined);
  const [message, setMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const isLoadingRef = useRef<boolean>(isLoading);
  const isDecryptingRef = useRef<boolean>(isDecrypting);
  const plRef = useRef<PrivateLoanInfoType | undefined>(undefined);

  const privateLoan = useMemo(() => {
    const c = getPrivateLoanByChainId(chainId);
    plRef.current = c;
    if (chainId !== undefined && (!c.address || c.address === ethers.ZeroAddress)) {
      setMessage(`PrivateLoan deployment not found for chainId=${chainId}.`);
    } else {
      // 清空仅与“未部署”相关的提示，避免在链未确定或已有地址时误提示
      setMessage("");
    }
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!privateLoan) return undefined;
    return Boolean(privateLoan.address) && privateLoan.address !== ethers.ZeroAddress;
  }, [privateLoan]);

  const canQuery = useMemo(() => !!(privateLoan.address && ethersReadonlyProvider && !isLoading), [privateLoan.address, ethersReadonlyProvider, isLoading]);
  const canMutate = useMemo(() => !!(privateLoan.address && instance && ethersSigner && !isLoading), [privateLoan.address, instance, ethersSigner, isLoading]);

  const loadLoansCount = useCallback(() => {
    if (isLoadingRef.current) return;
    if (!plRef.current?.address || !ethersReadonlyProvider) { setLoansCount(undefined); return; }
    isLoadingRef.current = true; setIsLoading(true);
    const thisAddress = plRef.current.address;
    const contract = new ethers.Contract(thisAddress!, plRef.current.abi, ethersReadonlyProvider) as any;
    if (typeof contract.loansCount !== "function") { setLoansCount(undefined); isLoadingRef.current = false; setIsLoading(false); setMessage("loansCount not supported"); return; }
    (contract as any).loansCount()
      .then((v: bigint) => { if (thisAddress === plRef.current?.address) setLoansCount(Number(v)); })
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersReadonlyProvider]);

  const loadBorrowerLoans = useCallback((borrower: `0x${string}` | undefined) => {
    if (isLoadingRef.current) return;
    if (!plRef.current?.address || !ethersReadonlyProvider || !borrower) { setBorrowerLoans(undefined); return; }
    isLoadingRef.current = true; setIsLoading(true);
    const contract = new ethers.Contract(plRef.current.address!, plRef.current.abi, ethersReadonlyProvider) as any;
    if (typeof contract.getBorrowerLoans !== "function") { setBorrowerLoans(undefined); isLoadingRef.current = false; setIsLoading(false); setMessage("getBorrowerLoans not supported"); return; }
    (contract as any).getBorrowerLoans(borrower)
      .then((ids: bigint[]) => setBorrowerLoans(ids.map((x) => Number(x))))
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersReadonlyProvider]);

  const loadLenderLoans = useCallback((lender: `0x${string}` | undefined) => {
    if (isLoadingRef.current) return;
    if (!plRef.current?.address || !ethersReadonlyProvider || !lender) { setLenderLoans(undefined); return; }
    isLoadingRef.current = true; setIsLoading(true);
    const contract = new ethers.Contract(plRef.current.address!, plRef.current.abi, ethersReadonlyProvider) as any;
    if (typeof contract.getLenderLoans !== "function") { setLenderLoans(undefined); isLoadingRef.current = false; setIsLoading(false); setMessage("getLenderLoans not supported"); return; }
    (contract as any).getLenderLoans(lender)
      .then((ids: bigint[]) => setLenderLoans(ids.map((x) => Number(x))))
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersReadonlyProvider]);

  const loadLoanById = useCallback((loanId: number | undefined) => {
    if (isLoadingRef.current) return;
    if (!plRef.current?.address || !ethersReadonlyProvider || loanId === undefined) { return; }
    isLoadingRef.current = true; setIsLoading(true);
    const thisAddress = plRef.current.address!;
    const contract = new ethers.Contract(thisAddress, plRef.current.abi, ethersReadonlyProvider) as any;
    if (typeof contract.getLoan !== "function") { isLoadingRef.current = false; setIsLoading(false); setMessage("getLoan not supported"); return; }
    (contract as any).getLoan(loanId)
      .then((res: any[]) => {
        if (thisAddress !== plRef.current?.address) return;
        const [borrower, lender, principal, aprBps, dueDate, paidAmount, createdAt, status, borrowerSigned, lenderSigned] = res as [string, string, string, string, string, string, bigint, number, boolean, boolean];
        setCurrentLoanId(loanId);
        setCurrentLoanHandles({ principal, aprBps, dueDate, paidAmount });
        setCurrentLoanClear(undefined);
        setCurrentLoanMeta({ borrower, lender, createdAt: Number(createdAt), status: Number(status), borrowerSigned, lenderSigned });
      })
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersReadonlyProvider]);

  const decryptLoadedLoan = useCallback(() => {
    if (isDecryptingRef.current) return;
    if (!privateLoan.address || !instance || !ethersSigner) return;
    if (!currentLoanHandles || currentLoanId === undefined) return;
    const thisChainId = chainId;
    const thisContractAddress = privateLoan.address;
    const thisEthersSigner = ethersSigner;
    isDecryptingRef.current = true; setIsDecrypting(true); setMessage("Start decrypt loan fields");
    const run = async () => {
      const isStale = () => thisContractAddress !== plRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisEthersSigner);
      try {
        const sig = await FhevmDecryptionSignature.loadOrSign(
          instance,
          [privateLoan.address as `0x${string}`],
          ethersSigner,
          fhevmDecryptionSignatureStorage
        );
        if (!sig) { setMessage("Unable to build FHEVM decryption signature"); return; }
        if (isStale()) { setMessage("Ignore FHEVM decryption"); return; }
        const res = await instance.userDecrypt(
          [
            { handle: currentLoanHandles.principal, contractAddress: thisContractAddress },
            { handle: currentLoanHandles.aprBps, contractAddress: thisContractAddress },
            { handle: currentLoanHandles.dueDate, contractAddress: thisContractAddress },
            { handle: currentLoanHandles.paidAmount, contractAddress: thisContractAddress },
          ],
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp,
          sig.durationDays
        );
        if (isStale()) { setMessage("Ignore FHEVM decryption"); return; }
        const toBigInt = (v: unknown): bigint | undefined => {
          if (typeof v === "bigint") return v;
          if (typeof v === "string") { try { return BigInt(v); } catch { return undefined; } }
          if (typeof v === "number") { try { return BigInt(v); } catch { return undefined; } }
          if (typeof v === "boolean") return v ? BigInt(1) : BigInt(0);
          return undefined;
        };
        setCurrentLoanClear({
          principal: toBigInt(res[currentLoanHandles.principal]),
          aprBps: toBigInt(res[currentLoanHandles.aprBps]),
          dueDate: toBigInt(res[currentLoanHandles.dueDate]),
          paidAmount: toBigInt(res[currentLoanHandles.paidAmount]),
        });
        setMessage("Loan fields decrypted");
      } finally {
        isDecryptingRef.current = false; setIsDecrypting(false);
      }
    };
    run();
  }, [fhevmDecryptionSignatureStorage, ethersSigner, privateLoan.address, instance, chainId, sameChain, sameSigner, currentLoanHandles, currentLoanId]);

  const createLoan = useCallback(async (
    principal: number,
    aprBps: number,
    dueDateSec: number,
    lenderAddress?: string
  ): Promise<number | undefined> => {
    if (isLoadingRef.current) return;
    if (!privateLoan.address || !instance || !ethersSigner) return;
    const thisChainId = chainId;
    const thisContractAddress = privateLoan.address;
    const thisEthersSigner = ethersSigner;
    isLoadingRef.current = true; setIsLoading(true); setMessage("Start createLoan...");
    const isStale = () => thisContractAddress !== plRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisEthersSigner);
    try {
      const contract = new ethers.Contract(thisContractAddress, privateLoan.abi, thisEthersSigner) as any;
      const input = instance.createEncryptedInput(thisContractAddress, thisEthersSigner.address);
      input.add64(principal);
      input.add32(aprBps);
      input.add64(dueDateSec);
      const enc = await input.encrypt();
      if (isStale()) { setMessage("Ignore createLoan"); return undefined; }
      let tx: ethers.TransactionResponse;
      const hasLenderParam = lenderAddress && ethers.isAddress(lenderAddress);
      const canUseWithLender = typeof (contract as any).createLoanWithLender === "function";
      if (hasLenderParam && canUseWithLender) {
        tx = await (contract as any).createLoanWithLender(
          enc.handles[0],
          enc.handles[1],
          enc.handles[2],
          lenderAddress,
          enc.inputProof
        );
      } else {
        if (hasLenderParam && !canUseWithLender) {
          setMessage("Deployed contract does not support createLoanWithLender; fallback to createLoan.");
        }
        if (typeof contract.createLoan !== "function") { setMessage("createLoan not supported by deployed contract ABI"); return undefined; }
        tx = await (contract as any).createLoan(enc.handles[0], enc.handles[1], enc.handles[2], enc.inputProof);
      }
      const receipt = await tx.wait();
      let createdId: number | undefined = undefined;
      try {
        const iface = new ethers.Interface(privateLoan.abi as any);
        for (const log of (receipt?.logs ?? [])) {
          try {
            const parsed = iface.parseLog(log);
            if (parsed?.name === "LoanCreated") {
              const idVal = parsed.args?.loanId ?? parsed.args?.[0];
              createdId = Number(idVal);
              break;
            }
          } catch { /* ignore parse errors for unrelated logs */ }
        }
      } catch { /* ignore */ }
      setMessage(`createLoan completed status=${receipt?.status}${createdId !== undefined ? ` loanId=${createdId}` : ""}`);
      loadLoansCount();
      return createdId;
    } catch {
      setMessage("createLoan failed");
      return undefined;
    } finally {
      isLoadingRef.current = false; setIsLoading(false);
    }
  }, [ethersSigner, privateLoan.address, privateLoan.abi, instance, chainId, loadLoansCount, sameChain, sameSigner]);

  const recordPayment = useCallback((loanId: number, amount: number) => {
    if (isLoadingRef.current) return;
    if (!privateLoan.address || !instance || !ethersSigner) return;
    const thisChainId = chainId;
    const thisContractAddress = privateLoan.address;
    const thisEthersSigner = ethersSigner;
    isLoadingRef.current = true; setIsLoading(true); setMessage("Start recordPayment...");
    const run = async () => {
      const isStale = () => thisContractAddress !== plRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisEthersSigner);
      try {
        const contract = new ethers.Contract(thisContractAddress, privateLoan.abi, thisEthersSigner) as any;
        const input = instance.createEncryptedInput(thisContractAddress, thisEthersSigner.address);
        input.add64(amount);
        const enc = await input.encrypt();
        if (isStale()) { setMessage("Ignore recordPayment"); return; }
        if (typeof contract.recordPayment !== "function") { setMessage("recordPayment not supported by deployed contract ABI"); return; }
        const tx: ethers.TransactionResponse = await (contract as any).recordPayment(loanId, enc.handles[0], enc.inputProof);
        const receipt = await tx.wait();
        setMessage(`recordPayment completed status=${receipt?.status}`);
        if (currentLoanId === loanId) {
          try {
            // 在同一确认区块读取最新句柄，避免缓存导致读取旧值
            const fresh = await (contract as any).getLoan(loanId, { blockTag: receipt?.blockNumber ?? "latest" });
            const [borrower, lender, principal, aprBps, dueDate, paidAmount, createdAt, status, borrowerSigned, lenderSigned] = fresh as [string, string, string, string, string, string, bigint, number, boolean, boolean];
            const handlesNow = { principal, aprBps, dueDate, paidAmount } as LoanHandles;
            setCurrentLoanHandles(handlesNow);
            setCurrentLoanMeta({ borrower, lender, createdAt: Number(createdAt), status: Number(status), borrowerSigned, lenderSigned });

            // 直接按最新句柄解密，立刻刷新 UI
            const sig = await FhevmDecryptionSignature.loadOrSign(
              instance,
              [thisContractAddress as `0x${string}`],
              thisEthersSigner,
              fhevmDecryptionSignatureStorage
            );
            if (sig) {
              const res = await instance.userDecrypt(
                [
                  { handle: handlesNow.principal, contractAddress: thisContractAddress },
                  { handle: handlesNow.aprBps, contractAddress: thisContractAddress },
                  { handle: handlesNow.dueDate, contractAddress: thisContractAddress },
                  { handle: handlesNow.paidAmount, contractAddress: thisContractAddress },
                ],
                sig.privateKey,
                sig.publicKey,
                sig.signature,
                sig.contractAddresses,
                sig.userAddress,
                sig.startTimestamp,
                sig.durationDays
              );
              const toBigInt = (v: unknown): bigint | undefined => {
                if (typeof v === "bigint") return v;
                if (typeof v === "string") { try { return BigInt(v); } catch { return undefined; } }
                if (typeof v === "number") { try { return BigInt(v); } catch { return undefined; } }
                if (typeof v === "boolean") return v ? BigInt(1) : BigInt(0);
                return undefined;
              };
              setCurrentLoanClear({
                principal: toBigInt(res[handlesNow.principal]),
                aprBps: toBigInt(res[handlesNow.aprBps]),
                dueDate: toBigInt(res[handlesNow.dueDate]),
                paidAmount: toBigInt(res[handlesNow.paidAmount]),
              });
            }
          } catch {
            // 回退到原有的刷新+解密逻辑
            loadLoanById(loanId);
            setTimeout(() => { if (currentLoanId === loanId) decryptLoadedLoan(); }, 200);
          }
        }
      } catch {
        setMessage("recordPayment failed");
      } finally {
        isLoadingRef.current = false; setIsLoading(false);
      }
    };
    run();
  }, [ethersSigner, privateLoan.address, privateLoan.abi, instance, chainId, loadLoanById, sameChain, sameSigner, currentLoanId, decryptLoadedLoan, fhevmDecryptionSignatureStorage]);

  const lenderSign = useCallback((loanId: number) => {
    if (isLoadingRef.current) return;
    if (!privateLoan.address || !ethersSigner) return;
    const contract = new ethers.Contract(privateLoan.address, privateLoan.abi, ethersSigner) as any;
    isLoadingRef.current = true; setIsLoading(true);
    if (typeof contract.lenderSign !== "function") { setMessage("lenderSign not supported by deployed contract ABI"); isLoadingRef.current = false; setIsLoading(false); return; }
    (contract as any).lenderSign(loanId)
      .then((tx: ethers.TransactionResponse) => tx.wait())
      .then(() => { setMessage("lenderSign completed"); if (currentLoanId === loanId) loadLoanById(loanId); })
      .catch(() => setMessage("lenderSign failed"))
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersSigner, privateLoan.address, privateLoan.abi, loadLoanById, currentLoanId]);

  const markRepaid = useCallback((loanId: number) => {
    if (isLoadingRef.current) return;
    if (!privateLoan.address || !ethersSigner) return;
    const contract = new ethers.Contract(privateLoan.address, privateLoan.abi, ethersSigner) as any;
    isLoadingRef.current = true; setIsLoading(true);
    if (typeof contract.markRepaid !== "function") { setMessage("markRepaid not supported"); isLoadingRef.current = false; setIsLoading(false); return; }
    (contract as any).markRepaid(loanId)
      .then((tx: ethers.TransactionResponse) => tx.wait())
      .then(() => { setMessage("markRepaid completed"); if (currentLoanId === loanId) loadLoanById(loanId); })
      .catch(() => setMessage("markRepaid failed"))
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersSigner, privateLoan.address, privateLoan.abi, loadLoanById, currentLoanId]);

  const markOverdue = useCallback((loanId: number) => {
    if (isLoadingRef.current) return;
    if (!privateLoan.address || !ethersSigner) return;
    const contract = new ethers.Contract(privateLoan.address, privateLoan.abi, ethersSigner) as any;
    isLoadingRef.current = true; setIsLoading(true);
    if (typeof contract.markOverdue !== "function") { setMessage("markOverdue not supported"); isLoadingRef.current = false; setIsLoading(false); return; }
    (contract as any).markOverdue(loanId)
      .then((tx: ethers.TransactionResponse) => tx.wait())
      .then(() => { setMessage("markOverdue completed"); if (currentLoanId === loanId) loadLoanById(loanId); })
      .catch(() => setMessage("markOverdue failed"))
      .finally(() => { isLoadingRef.current = false; setIsLoading(false); });
  }, [ethersSigner, privateLoan.address, privateLoan.abi, loadLoanById, currentLoanId]);

  useEffect(() => { loadLoansCount(); }, [loadLoansCount]);

  return {
    contractAddress: privateLoan.address,
    isDeployed,
    canQuery,
    canMutate,
    loansCount,
    borrowerLoans,
    lenderLoans,
    currentLoanId,
    currentLoanHandles,
    currentLoanClear,
    currentLoanMeta,
    message,
    isLoading,
    isDecrypting,
    loadLoansCount,
    loadBorrowerLoans,
    loadLenderLoans,
    loadLoanById,
    decryptLoadedLoan,
    createLoan,
    recordPayment,
    lenderSign,
    markRepaid,
    markOverdue,
  };
};


