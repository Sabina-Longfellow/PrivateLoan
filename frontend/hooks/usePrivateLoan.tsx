"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import type { FhevmInstance } from "@/fhevm/fhevmTypes";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";
import { PrivateLoanABI } from "@/abi/PrivateLoanABI";
import { PrivateLoanAddresses } from "@/abi/PrivateLoanAddresses";

export type DecryptedField = { handle: string; clear: string | bigint | boolean };

function getPrivateLoanByChainId(chainId: number | undefined) {
  if (!chainId) {
    return { abi: PrivateLoanABI.abi } as const;
  }
  const entry = PrivateLoanAddresses[chainId.toString() as keyof typeof PrivateLoanAddresses];
  if (!("address" in entry) || entry.address === ethers.ZeroAddress) {
    return { abi: PrivateLoanABI.abi, chainId } as const;
  }
  return {
    address: entry?.address as `0x${string}` | undefined,
    chainId: entry?.chainId ?? chainId,
    chainName: entry?.chainName,
    abi: PrivateLoanABI.abi,
  } as const;
}

export const usePrivateLoan = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: React.RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: React.RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
}) => {
  const { instance, fhevmDecryptionSignatureStorage, chainId, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner } = parameters;

  const [loansCount, setLoansCount] = useState<number | undefined>(undefined);
  const [loanIdInput, setLoanIdInput] = useState<number>(0);
  const [loanGetResult, setLoanGetResult] = useState<{
    borrower?: string;
    lender?: string;
    principal?: string;
    aprBps?: string;
    dueDate?: string;
    paidAmount?: string;
    createdAt?: bigint;
    status?: number;
    borrowerSigned?: boolean;
    lenderSigned?: boolean;
  } | undefined>(undefined);
  const [decResults, setDecResults] = useState<Record<string, bigint>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState("");

  const contractRef = useRef<ReturnType<typeof getPrivateLoanByChainId> | undefined>(undefined);
  const isBusyRef = useRef<boolean>(isBusy);
  isBusyRef.current = isBusy;

  const pl = useMemo(() => {
    const c = getPrivateLoanByChainId(chainId);
    contractRef.current = c;
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!pl) return undefined;
    return Boolean(pl.address) && pl.address !== ethers.ZeroAddress;
  }, [pl]);

  const canView = useMemo(() => !!(pl.address && ethersReadonlyProvider && !isBusy), [pl.address, ethersReadonlyProvider, isBusy]);

  const refreshLoansCount = useCallback(() => {
    if (isBusyRef.current) return;
    if (!pl.address || !ethersReadonlyProvider) {
      setLoansCount(undefined); return;
    }
    setIsBusy(true);
    const thisAddress = pl.address;
    const c = new ethers.Contract(thisAddress, pl.abi, ethersReadonlyProvider);
    c.loansCount().then((v: bigint) => { if (sameChain.current(chainId) && thisAddress === contractRef.current?.address) setLoansCount(Number(v)); }).finally(() => setIsBusy(false));
  }, [ethersReadonlyProvider, sameChain, chainId, pl.address, pl.abi]);

  useEffect(() => { refreshLoansCount(); }, [refreshLoansCount]);

  const getLoan = useCallback((id: number) => {
    if (isBusyRef.current) return;
    if (!pl.address || !ethersReadonlyProvider) { setLoanGetResult(undefined); return; }
    setIsBusy(true);
    const thisAddress = pl.address;
    const c = new ethers.Contract(thisAddress, pl.abi, ethersReadonlyProvider);
    c.getLoan(id).then((r: any) => {
      if (!sameChain.current(chainId) || thisAddress !== contractRef.current?.address) return;
      const [borrower, lender, principal, aprBps, dueDate, paidAmount, createdAt, status, borrowerSigned, lenderSigned] = r;
      setLoanGetResult({ borrower, lender, principal, aprBps, dueDate, paidAmount, createdAt, status, borrowerSigned, lenderSigned });
    }).finally(() => setIsBusy(false));
  }, [ethersReadonlyProvider, sameChain, chainId, pl.address, pl.abi]);

  const canDecrypt = useMemo(() => !!(pl.address && instance && ethersSigner && loanGetResult && !isBusy), [pl.address, instance, ethersSigner, loanGetResult, isBusy]);

  const decryptFields = useCallback(() => {
    if (isBusyRef.current) return;
    if (!pl.address || !instance || !ethersSigner || !loanGetResult) return;
    setIsBusy(true);
    const thisChainId = chainId;
    const thisAddress = pl.address as `0x${string}`;
    const thisSigner = ethersSigner;
    const thisLoan = loanGetResult;
    const handles: { handle: string; contractAddress: `0x${string}` }[] = [];
    for (const k of ["principal", "aprBps", "dueDate", "paidAmount"] as const) {
      const h = (thisLoan as any)[k];
      if (h && h !== ethers.ZeroHash) handles.push({ handle: h, contractAddress: thisAddress });
    }
    const isStale = () => thisAddress !== contractRef.current?.address || !sameChain.current(thisChainId) || !sameSigner.current(thisSigner);
    const run = async () => {
      try {
        const sig = await FhevmDecryptionSignature.loadOrSign(
          instance,
          [thisAddress],
          thisSigner,
          fhevmDecryptionSignatureStorage
        );
        if (!sig) { setMessage("Unable to build FHEVM decryption signature"); return; }
        const res = await instance.userDecrypt(handles, sig.privateKey, sig.publicKey, sig.signature, sig.contractAddresses, sig.userAddress, sig.startTimestamp, sig.durationDays);
        if (isStale()) return;
        const next: Record<string, bigint> = {};
        for (const h of handles) {
          const v = res[h.handle] as unknown;
          if (typeof v === "bigint") {
            next[h.handle] = v;
          } else if (typeof v === "string") {
            try { next[h.handle] = BigInt(v); } catch { /* ignore */ }
          } else if (typeof v === "boolean") {
            next[h.handle] = v ? BigInt(1) : BigInt(0);
          }
        }
        setDecResults(next);
        setMessage("Decryption completed");
      } finally { setIsBusy(false); }
    };
    run();
  }, [pl.address, instance, ethersSigner, loanGetResult, chainId, sameChain, sameSigner, fhevmDecryptionSignatureStorage]);

  const canCreateLoan = useMemo(() => !!(pl.address && instance && ethersSigner && !isBusy), [pl.address, instance, ethersSigner, isBusy]);
  const createLoan = useCallback((principal: number, aprBps: number, dueDateTs: number) => {
    if (isBusyRef.current) return;
    if (!pl.address || !instance || !ethersSigner) return;
    setIsBusy(true);
    const c = new ethers.Contract(pl.address, pl.abi, ethersSigner);
    const run = async () => {
      try {
        await new Promise((r) => setTimeout(r, 100));
        const input = instance.createEncryptedInput(pl.address as `0x${string}`, ethersSigner.address);
        input.add64(principal);
        input.add32(aprBps);
        input.add64(dueDateTs);
        const enc = await input.encrypt();
        const tx = await c.createLoan(enc.handles[0], enc.handles[1], enc.handles[2], enc.inputProof);
        await tx.wait();
        setMessage("createLoan completed");
        refreshLoansCount();
      } catch { setMessage("createLoan failed"); } finally { setIsBusy(false); }
    };
    run();
  }, [pl.address, pl.abi, instance, ethersSigner, refreshLoansCount]);

  const canLenderSign = useMemo(() => !!(pl.address && ethersSigner && !isBusy), [pl.address, ethersSigner, isBusy]);
  const lenderSign = useCallback((id: number) => {
    if (isBusyRef.current) return;
    if (!pl.address || !ethersSigner) return;
    setIsBusy(true);
    const c = new ethers.Contract(pl.address, pl.abi, ethersSigner);
    c.lenderSign(id).then((tx: ethers.TransactionResponse) => tx.wait()).then(() => setMessage("lenderSign completed")).finally(() => setIsBusy(false));
  }, [pl.address, pl.abi, ethersSigner]);

  const canRecordPayment = useMemo(() => !!(pl.address && instance && ethersSigner && !isBusy), [pl.address, instance, ethersSigner, isBusy]);
  const recordPayment = useCallback((id: number, amount: number) => {
    if (isBusyRef.current) return;
    if (!pl.address || !instance || !ethersSigner) return;
    setIsBusy(true);
    const c = new ethers.Contract(pl.address, pl.abi, ethersSigner);
    const run = async () => {
      try {
        await new Promise((r) => setTimeout(r, 100));
        const input = instance.createEncryptedInput(pl.address as `0x${string}`, ethersSigner.address);
        input.add64(amount);
        const enc = await input.encrypt();
        const tx = await c.recordPayment(id, enc.handles[0], enc.inputProof);
        await tx.wait();
        setMessage("recordPayment completed");
      } catch { setMessage("recordPayment failed"); } finally { setIsBusy(false); }
    };
    run();
  }, [pl.address, pl.abi, instance, ethersSigner]);

  const markRepaid = useCallback((id: number) => {
    if (isBusyRef.current) return;
    if (!pl.address || !ethersSigner) return;
    setIsBusy(true);
    const c = new ethers.Contract(pl.address, pl.abi, ethersSigner);
    c.markRepaid(id).then((tx: ethers.TransactionResponse) => tx.wait()).then(() => setMessage("markRepaid completed")).finally(() => setIsBusy(false));
  }, [pl.address, pl.abi, ethersSigner]);

  const markOverdue = useCallback((id: number) => {
    if (isBusyRef.current) return;
    if (!pl.address || !ethersSigner) return;
    setIsBusy(true);
    const c = new ethers.Contract(pl.address, pl.abi, ethersSigner);
    c.markOverdue(id).then((tx: ethers.TransactionResponse) => tx.wait()).then(() => setMessage("markOverdue completed")).finally(() => setIsBusy(false));
  }, [pl.address, pl.abi, ethersSigner]);

  return {
    address: pl.address,
    isDeployed,
    loansCount,
    refreshLoansCount,
    loanIdInput,
    setLoanIdInput,
    getLoan,
    loanGetResult,
    canDecrypt,
    decryptFields,
    decResults,
    canCreateLoan,
    createLoan,
    canLenderSign,
    lenderSign,
    canRecordPayment,
    recordPayment,
    markRepaid,
    markOverdue,
    message,
    canView,
  };
};


