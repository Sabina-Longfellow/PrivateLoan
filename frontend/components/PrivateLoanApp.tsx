"use client";

import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { usePrivateLoanV2 } from "@/hooks/usePrivateLoanV2";
import { useState } from "react";

type TabType = "dashboard" | "loan-details" | "borrowings" | "lendings" | "create";

export const PrivateLoanApp = () => {
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const { instance: fhevmInstance, status: fhevmStatus, error: fhevmError } = useFhevm({
    provider,
    chainId,
    initialMockChains,
    enabled: true,
  });

  const pl = usePrivateLoanV2({
    instance: fhevmInstance,
    fhevmDecryptionSignatureStorage,
    eip1193Provider: provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  const [activeTab, setActiveTab] = useState<TabType>("dashboard");
  const [createPrincipal, setCreatePrincipal] = useState("1000");
  const [createAprBps, setCreateAprBps] = useState("500");
  const [recordAmount, setRecordAmount] = useState("100");
  const [expectedLender, setExpectedLender] = useState("");
  const [dueDateInput, setDueDateInput] = useState("");
  const [aboutToCreateId, setAboutToCreateId] = useState<number | undefined>(undefined);
  const isCurrentBorrower = (pl.currentLoanMeta?.borrower?.toLowerCase?.() ?? "") === (accounts?.[0]?.toLowerCase?.() ?? "");
  const isCurrentLender = (pl.currentLoanMeta?.lender?.toLowerCase?.() ?? "") === (accounts?.[0]?.toLowerCase?.() ?? "");
  const isExpectedLender = (expectedLender?.toLowerCase?.() ?? "") === (accounts?.[0]?.toLowerCase?.() ?? "");

  const buttonClass =
    "inline-flex items-center justify-center rounded-lg px-4 py-2.5 font-semibold text-black shadow-lg " +
    "bg-gradient-to-r from-cyan-400 to-blue-400 hover:from-cyan-300 hover:to-blue-300 " +
    "transition-all duration-200 active:scale-95 " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black " +
    "disabled:opacity-40 disabled:pointer-events-none disabled:cursor-not-allowed";

  const secondaryButtonClass =
    "inline-flex items-center justify-center rounded-lg px-4 py-2.5 font-semibold text-white shadow-lg " +
    "bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 " +
    "transition-all duration-200 active:scale-95 " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black " +
    "disabled:opacity-40 disabled:pointer-events-none disabled:cursor-not-allowed";

  if (!isConnected) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-6">
          <div className="space-y-2">
            <h1 className="text-5xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
              Private Loan DApp
            </h1>
            <p className="text-gray-400 text-lg">Powered by Zama FHEVM</p>
          </div>
          <button className={buttonClass} disabled={isConnected} onClick={connect}>
            <span className="text-lg px-6 py-2">Connect to MetaMask</span>
          </button>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: "dashboard" as TabType, label: "Dashboard", icon: "📊" },
    { id: "loan-details" as TabType, label: "Loan Details", icon: "🔍" },
    { id: "borrowings" as TabType, label: "My Borrowings", icon: "💰" },
    { id: "lendings" as TabType, label: "My Lendings", icon: "🏦" },
    { id: "create" as TabType, label: "Create Loan", icon: "➕" },
  ];

  return (
    <div className="w-full min-h-screen">
      {/* Header */}
      <div className="bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 border-b border-gray-700 px-6 py-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                Private Loan DApp
              </h1>
              <p className="text-gray-400 text-sm mt-1">Secure lending powered by FHEVM</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Connected Account</p>
              <p className="text-sm font-mono text-cyan-400">{accounts?.[0]?.slice(0, 6)}...{accounts?.[0]?.slice(-4)}</p>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex gap-2 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  px-5 py-3 rounded-lg font-medium transition-all duration-200 whitespace-nowrap flex items-center gap-2
                  ${activeTab === tab.id
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-black shadow-lg shadow-cyan-500/30'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
                  }
                `}
              >
                <span className="text-lg">{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Dashboard Tab */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* FHEVM Instance Card */}
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-cyan-400 mb-4 flex items-center gap-2">
                <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse"></span>
                FHEVM Instance
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <span className="text-gray-400 text-sm">Status</span>
                  <p className="font-mono text-white bg-gray-800 px-3 py-2 rounded-md mt-1">{fhevmStatus}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-sm">Error</span>
                  <p className={`font-mono px-3 py-2 rounded-md mt-1 ${fhevmError ? 'text-red-400 bg-red-950' : 'text-emerald-400 bg-emerald-950'}`}>
                    {fhevmError ? (fhevmError instanceof Error ? fhevmError.message : String(fhevmError)) : "No Error"}
                  </p>
                </div>
              </div>
            </div>

            {/* Chain Info Card */}
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-blue-400 mb-4 flex items-center gap-2">
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-pulse"></span>
                Chain Information
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <span className="text-gray-400 text-sm">Chain ID</span>
                  <p className="font-mono text-white bg-gray-800 px-3 py-2 rounded-md mt-1">{chainId}</p>
                </div>
                <div className="md:col-span-2">
                  <span className="text-gray-400 text-sm">Contract Address</span>
                  <p className="font-mono text-white bg-gray-800 px-3 py-2 rounded-md mt-1 text-xs break-all">{pl.contractAddress}</p>
                </div>
              </div>
            </div>

            {/* Total Loans Card */}
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-emerald-400 mb-4">Total Loans</h2>
              <div className="flex gap-3 items-center flex-wrap">
                <button className={buttonClass} disabled={!pl.canQuery} onClick={pl.loadLoansCount}>
                  Refresh Count
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-gray-400">Count:</span>
                  <span className="font-mono text-3xl font-bold text-white">{pl.loansCount ?? "-"}</span>
                </div>
              </div>
            </div>

            {/* Status Message */}
            {pl.message && (
              <div className="bg-gradient-to-br from-blue-950 to-cyan-950 border border-blue-700 rounded-xl p-5 shadow-2xl">
                <div className="flex items-start gap-3">
                  <span className="text-blue-400 font-semibold">Message:</span>
                  <span className="font-mono text-white break-all">{pl.message}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Loan Details Tab */}
        {activeTab === "loan-details" && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-cyan-400 mb-6">Get Loan Details</h2>
              
              {/* Input and Actions */}
              <div className="flex gap-3 items-center flex-wrap mb-6">
                <input
                  type="number"
                  placeholder="Enter Loan ID"
                  className="min-w-[150px]"
                  onChange={(e) => pl.loadLoanById(Number(e.target.value))}
                />
                <button className={buttonClass} disabled={!pl.canQuery} onClick={() => pl.loadLoanById(pl.currentLoanId)}>
                  Load Loan
                </button>
                <button className={secondaryButtonClass} disabled={!pl.canQuery || !(isCurrentBorrower || isCurrentLender)} onClick={pl.decryptLoadedLoan}>
                  Decrypt Fields
                </button>
                <button
                  className={buttonClass}
                  disabled={!pl.canMutate || pl.currentLoanId === undefined || (pl.currentLoanMeta?.lender ? !isCurrentLender : !isExpectedLender)}
                  onClick={() => pl.lenderSign(pl.currentLoanId as number)}
                >
                  Sign as Lender
                </button>
              </div>

              {/* Loan Details Display */}
              <div className="bg-black bg-opacity-40 rounded-lg p-6 space-y-4 border border-gray-700">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Borrower Address</span>
                    <p className="font-mono text-sm text-white bg-gray-800 px-3 py-2 rounded break-all">{pl.currentLoanMeta?.borrower || "-"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Lender Address</span>
                    <p className="font-mono text-sm text-white bg-gray-800 px-3 py-2 rounded break-all">{pl.currentLoanMeta?.lender || "-"}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Principal</span>
                    <p className="font-mono text-cyan-300 bg-gray-800 px-3 py-2 rounded">{pl.currentLoanClear?.principal?.toString() ?? "🔒 encrypted"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">APR (basis points)</span>
                    <p className="font-mono text-cyan-300 bg-gray-800 px-3 py-2 rounded">{pl.currentLoanClear?.aprBps?.toString() ?? "🔒 encrypted"}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Due Date</span>
                    <p className="font-mono text-cyan-300 bg-gray-800 px-3 py-2 rounded">{pl.currentLoanClear?.dueDate !== undefined ? new Date(Number(pl.currentLoanClear?.dueDate) * 1000).toLocaleString() : "🔒 encrypted"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Paid Amount</span>
                    <p className="font-mono text-cyan-300 bg-gray-800 px-3 py-2 rounded">{pl.currentLoanClear?.paidAmount?.toString() ?? "🔒 encrypted"}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Status</span>
                    <p className="font-mono text-emerald-300 bg-gray-800 px-3 py-2 rounded">{pl.currentLoanMeta?.status || "-"}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Borrower Signed</span>
                    <p className="font-mono text-blue-300 bg-gray-800 px-3 py-2 rounded">{String(pl.currentLoanMeta?.borrowerSigned ?? "-")}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-400 text-sm">Lender Signed</span>
                    <p className="font-mono text-blue-300 bg-gray-800 px-3 py-2 rounded">{String(pl.currentLoanMeta?.lenderSigned ?? "-")}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* My Borrowings Tab */}
        {activeTab === "borrowings" && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-blue-400 mb-6">My Borrower Loans</h2>
              
              <div className="flex gap-3 items-center flex-wrap mb-4">
                <button className={buttonClass} disabled={!pl.canQuery} onClick={() => pl.loadBorrowerLoans(accounts?.[0] as `0x${string}` | undefined)}>
                  Refresh Loans
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-gray-400">Loan IDs:</span>
                  <span className="font-mono text-white bg-gray-800 px-3 py-1 rounded-md">{pl.borrowerLoans ? JSON.stringify(pl.borrowerLoans) : "[]"}</span>
                </div>
              </div>

              {/* Loan Buttons */}
              {pl.borrowerLoans && pl.borrowerLoans.length > 0 ? (
                <div className="flex gap-2 items-center flex-wrap mb-6">
                  {pl.borrowerLoans.map((id) => (
                    <button key={id} className={secondaryButtonClass} onClick={() => { pl.loadLoanById(id); setActiveTab("loan-details"); }} disabled={!pl.canQuery}>
                      Loan #{id}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-center py-8">No borrower loans found</p>
              )}

              {/* Record Payment */}
              <div className="border-t border-gray-700 pt-6 mt-6">
                <h3 className="text-lg font-semibold text-white mb-4">Record Payment</h3>
                <div className="flex gap-3 items-center flex-wrap">
                  <div className="flex-1 min-w-[200px]">
                    <label className="text-gray-400 text-sm block mb-1">Payment Amount</label>
                    <input
                      type="number"
                      placeholder="Enter amount"
                      value={recordAmount}
                      onChange={(e) => setRecordAmount(e.target.value)}
                    />
                  </div>
                  <button
                    className={buttonClass + " mt-5"}
                    disabled={!pl.canMutate || pl.currentLoanId === undefined || Number.isNaN(Number(recordAmount)) || !isCurrentBorrower}
                    onClick={() => pl.recordPayment(pl.currentLoanId as number, Number(recordAmount))}
                  >
                    Record Payment
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* My Lendings Tab */}
        {activeTab === "lendings" && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-emerald-400 mb-6">My Lender Loans</h2>
              
              <div className="flex gap-3 items-center flex-wrap mb-4">
                <button className={buttonClass} disabled={!pl.canQuery} onClick={() => pl.loadLenderLoans(accounts?.[0] as `0x${string}` | undefined)}>
                  Refresh Loans
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-gray-400">Loan IDs:</span>
                  <span className="font-mono text-white bg-gray-800 px-3 py-1 rounded-md">{pl.lenderLoans ? JSON.stringify(pl.lenderLoans) : "[]"}</span>
                </div>
              </div>

              {/* Loan Buttons */}
              {pl.lenderLoans && pl.lenderLoans.length > 0 ? (
                <div className="flex gap-2 items-center flex-wrap mb-6">
                  {pl.lenderLoans.map((id) => (
                    <button key={id} className={secondaryButtonClass} onClick={() => { pl.loadLoanById(id); setActiveTab("loan-details"); }} disabled={!pl.canQuery}>
                      Loan #{id}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-center py-8">No lender loans found</p>
              )}

              {/* Mark Status */}
              <div className="border-t border-gray-700 pt-6 mt-6">
                <h3 className="text-lg font-semibold text-white mb-4">Mark Loan Status</h3>
                <div className="flex gap-3 items-center flex-wrap">
                  <button className={buttonClass} disabled={!pl.canMutate || pl.currentLoanId === undefined || !isCurrentLender} onClick={() => pl.markRepaid(pl.currentLoanId as number)}>
                    Mark as Repaid
                  </button>
                  <button className={secondaryButtonClass} disabled={!pl.canMutate || pl.currentLoanId === undefined || !isCurrentLender} onClick={() => pl.markOverdue(pl.currentLoanId as number)}>
                    Mark as Overdue
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create Loan Tab */}
        {activeTab === "create" && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-gray-900 to-gray-800 border border-cyan-700 rounded-xl p-6 shadow-2xl">
              <h2 className="text-xl font-bold text-cyan-400 mb-6">Create New Loan</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="text-gray-400 text-sm block mb-2">Principal Amount</label>
                  <input
                    type="number"
                    placeholder="e.g., 1000"
                    value={createPrincipal}
                    onChange={(e) => setCreatePrincipal(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-gray-400 text-sm block mb-2">APR (basis points)</label>
                  <input
                    type="number"
                    placeholder="e.g., 500 (5%)"
                    value={createAprBps}
                    onChange={(e) => setCreateAprBps(e.target.value)}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-gray-400 text-sm block mb-2">Expected Lender Address</label>
                  <input
                    type="text"
                    placeholder="0x..."
                    value={expectedLender}
                    onChange={(e) => setExpectedLender(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-gray-400 text-sm block mb-2">Due Date</label>
                  <input
                    type="datetime-local"
                    value={dueDateInput}
                    onChange={(e) => setDueDateInput(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    className={buttonClass + " w-full"}
                    disabled={!pl.canMutate || Number.isNaN(Number(createPrincipal)) || Number.isNaN(Number(createAprBps))}
                    onClick={() => {
                      if (typeof pl.loansCount === "number") setAboutToCreateId(pl.loansCount);
                      const dueSec = dueDateInput ? Math.floor(new Date(dueDateInput).getTime() / 1000) : Math.floor(Date.now()/1000) + 86400;
                      pl.createLoan(Number(createPrincipal), Number(createAprBps), dueSec, expectedLender).then((createdId) => {
                        if (typeof createdId === "number") {
                          setAboutToCreateId(createdId);
                        }
                      });
                    }}
                  >
                    Create Loan
                  </button>
                </div>
              </div>

              {aboutToCreateId !== undefined && (
                <div className="bg-cyan-950 bg-opacity-30 border border-cyan-700 rounded-lg p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-cyan-400 font-semibold">Created Loan ID:</span>
                    <span className="font-mono text-2xl font-bold text-cyan-300">{aboutToCreateId}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};



