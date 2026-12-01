import React, { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Html5Qrcode } from "html5-qrcode";

export interface HomeMemberItem {
  id: string;
  home_id: string;
  user_id: string;
  name?: string | null;
  email?: string | null;
  role: string;
  created_at?: string | null;
}

export interface HomeAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  homeId: string;
  homeName?: string;
  apiBaseUrl?: string;
  authToken?: string | null;
  onMembershipChanged?: () => void;
}

interface InviteQrResponse {
  invite_id: string;
  home_id: string;
  token: string;
  qr_payload: string;
  role: string;
  expires_at: string;
  max_uses: number | null;
}

type ActiveTab = "qr" | "scan" | "members";

const DEFAULT_API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL || "";

function resolveAuthToken(explicitToken?: string | null): string | null {
  if (explicitToken) return explicitToken;
  return (
    localStorage.getItem("access_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("auth_token")
  );
}

export const HomeAccessModal: React.FC<HomeAccessModalProps> = ({
  isOpen,
  onClose,
  homeId,
  homeName,
  apiBaseUrl = DEFAULT_API_BASE,
  authToken,
  onMembershipChanged,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("qr");

  // QR Generate state
  const [expiresInHours, setExpiresInHours] = useState<number>(72);
  const [inviteData, setInviteData] = useState<InviteQrResponse | null>(null);
  const [generatingQr, setGeneratingQr] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // Scan / Join state
  const [manualToken, setManualToken] = useState<string>("");
  const [joining, setJoining] = useState<boolean>(false);
  const [scanningActive, setScanningActive] = useState<boolean>(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isStartingCameraRef = useRef<boolean>(false);
  const isHandlingScanRef = useRef<boolean>(false);
  const scannerContainerId = "ht-home-qr-reader";

  // Members state
  const [members, setMembers] = useState<HomeMemberItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState<boolean>(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);

  // Feedback state
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const baseUrl = apiBaseUrl.replace(/\/+$/, "");
  const apiPrefix = baseUrl.endsWith("/api/v1")
    ? baseUrl
    : `${baseUrl}/api/v1`;

  const getHeaders = useCallback((): HeadersInit => {
    const token = resolveAuthToken(authToken);
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
  }, [authToken]);

  const stopCameraScanner = useCallback(async () => {
    isStartingCameraRef.current = false;
    isHandlingScanRef.current = false;
    setScanningActive(false);

    const instance = scannerRef.current;
    scannerRef.current = null;

    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop errors if already stopped
      }
      try {
        await instance.clear();
      } catch {
        // Ignore clear errors on unmount
      }
    }
  }, []);

  const fetchMembers = useCallback(async () => {
    if (!homeId) return;
    setLoadingMembers(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${apiPrefix}/homes/${encodeURIComponent(homeId)}/members`,
        {
          method: "GET",
          headers: getHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "মেম্বার লিস্ট লোড করা যায়নি");
      }
      setMembers(Array.isArray(data.members) ? data.members : []);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "মেম্বার লিস্ট আনতে সমস্যা হয়েছে"
      );
    } finally {
      setLoadingMembers(false);
    }
  }, [apiPrefix, getHeaders, homeId]);

  const handleGenerateQr = useCallback(async () => {
    if (!homeId) return;
    setGeneratingQr(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setCopied(false);

    try {
      const res = await fetch(
        `${apiPrefix}/homes/${encodeURIComponent(homeId)}/invite-qr`,
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            expires_in_hours: expiresInHours,
            role: "MEMBER",
            max_uses: null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "QR কোড তৈরি করা যায়নি");
      }
      setInviteData(data);
      setSuccessMsg("নতুন QR ইনভাইট কোড তৈরি হয়েছে।");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "QR জেনারেট করতে সমস্যা হয়েছে"
      );
    } finally {
      setGeneratingQr(false);
    }
  }, [apiPrefix, expiresInHours, getHeaders, homeId]);

  const handleJoinByToken = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim();
      if (!trimmed) {
        setErrorMsg("অনুগ্রহ করে QR কোড স্ক্যান করুন অথবা টোকেন বসান।");
        return;
      }

      setJoining(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      try {
        await stopCameraScanner();

        const res = await fetch(`${apiPrefix}/homes/join-by-qr`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ token: trimmed }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || "হোমে যুক্ত হওয়া যায়নি");
        }

        setSuccessMsg(
          data.message || `${data.home_name || "Home"}-এ যুক্ত হয়েছেন।`
        );
        setManualToken("");
        onMembershipChanged?.();
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "Join করতে সমস্যা হয়েছে"
        );
      } finally {
        setJoining(false);
      }
    },
    [apiPrefix, getHeaders, onMembershipChanged, stopCameraScanner]
  );

  const startCameraScanner = useCallback(async () => {
    if (isStartingCameraRef.current || scannerRef.current?.isScanning) {
      return;
    }

    isStartingCameraRef.current = true;
    isHandlingScanRef.current = false;
    setErrorMsg(null);
    setSuccessMsg(null);
    setScanningActive(true);

    // Wait one animation frame so the container div is rendered before Html5Qrcode mounts
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve())
    );

    if (!isStartingCameraRef.current) {
      return;
    }

    try {
      const containerEl = document.getElementById(scannerContainerId);
      if (!containerEl) {
        throw new Error("Scanner container not found");
      }

      const html5Qr = new Html5Qrcode(scannerContainerId);
      scannerRef.current = html5Qr;

      await html5Qr.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          if (isHandlingScanRef.current) return;
          isHandlingScanRef.current = true;
          setManualToken(decodedText);
          void handleJoinByToken(decodedText);
        },
        () => {
          // Normal frame scan miss; keep camera running
        }
      );
    } catch {
      await stopCameraScanner();
      setErrorMsg(
        "ক্যামেরা চালু করা যায়নি বা পারমিশন দেওয়া হয়নি। নিচে সরাসরি QR টোকেন/লিঙ্ক পেস্ট করে Join করতে পারেন।"
      );
    } finally {
      isStartingCameraRef.current = false;
    }
  }, [handleJoinByToken, stopCameraScanner]);

  const handleRemoveMember = async (targetUserId: string) => {
    if (!homeId || !targetUserId) return;
    setRemovingUserId(targetUserId);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(
        `${apiPrefix}/homes/${encodeURIComponent(
          homeId
        )}/members/${encodeURIComponent(targetUserId)}`,
        {
          method: "DELETE",
          headers: getHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "মেম্বার রিমুভ করা যায়নি");
      }

      setMembers((prev) => prev.filter((m) => m.user_id !== targetUserId));
      setSuccessMsg(data.message || "মেম্বারের অ্যাক্সেস বাতিল করা হয়েছে।");
      onMembershipChanged?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "রিমুভ করতে সমস্যা হয়েছে"
      );
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleCopyPayload = async () => {
    if (!inviteData) return;
    const textToCopy = inviteData.qr_payload || inviteData.token;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg("কপি করা যায়নি, টোকেনটি ম্যানুয়ালি কপি করুন।");
    }
  };

  useEffect(() => {
    if (!isOpen) {
      void stopCameraScanner();
      setErrorMsg(null);
      setSuccessMsg(null);
      return;
    }

    if (activeTab === "qr" && !inviteData && homeId) {
      void handleGenerateQr();
    } else if (activeTab === "members" && homeId) {
      void fetchMembers();
    }

    if (activeTab !== "scan") {
      void stopCameraScanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeTab, homeId]);

  useEffect(() => {
    return () => {
      void stopCameraScanner();
    };
  }, [stopCameraScanner]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-bento border border-theme-border bg-card p-5 text-text-main shadow-soft">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-theme-border pb-3">
          <div>
            <h2 className="text-lg font-bold text-text-main">
              Shared Pump / Home Access
            </h2>
            <p className="text-xs text-muted">
              Home:{" "}
              <span className="font-semibold text-text-main">
                {homeName || homeId}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCameraScanner();
              onClose();
            }}
            className="rounded-xl px-2.5 py-1 text-sm text-muted transition hover:bg-elevated hover:text-text-main"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-theme-border bg-elevated p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("qr")}
            className={`rounded-lg py-2 transition ${
              activeTab === "qr"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:text-text-main"
            }`}
          >
            QR Share
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("scan")}
            className={`rounded-lg py-2 transition ${
              activeTab === "scan"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:text-text-main"
            }`}
          >
            Scan / Join
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("members")}
            className={`rounded-lg py-2 transition ${
              activeTab === "members"
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:text-text-main"
            }`}
          >
            Members
          </button>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500">
            {successMsg}
          </div>
        )}

        {/* Tab 1: Generate QR */}
        {activeTab === "qr" && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-theme-border bg-elevated/70 p-3 text-xs">
              <label htmlFor="qr-expiry" className="font-medium text-text-main">
                মেয়াদ (ঘণ্টা):
              </label>
              <select
                id="qr-expiry"
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                className="rounded-xl border border-theme-border bg-card px-2.5 py-1.5 text-text-main outline-none focus:border-accent"
              >
                <option value={24}>24 Hours</option>
                <option value={72}>72 Hours (3 Days)</option>
                <option value={168}>168 Hours (7 Days)</option>
                <option value={720}>720 Hours (30 Days)</option>
              </select>
              <button
                type="button"
                onClick={() => void handleGenerateQr()}
                disabled={generatingQr}
                className="rounded-xl border border-theme-border bg-card px-3 py-1.5 font-semibold text-text-main transition hover:border-accent/50 hover:text-accent disabled:opacity-50"
              >
                {generatingQr ? "Generating..." : "New QR"}
              </button>
            </div>

            {inviteData ? (
              <div className="flex flex-col items-center rounded-xl border border-theme-border bg-white p-4 text-slate-900">
                <QRCodeSVG
                  value={inviteData.qr_payload || inviteData.token}
                  size={190}
                />
                <p className="mt-3 max-w-full break-all text-center font-mono text-[11px] text-slate-600">
                  {inviteData.token}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Expires: {new Date(inviteData.expires_at).toLocaleString()}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyPayload()}
                  className="mt-3 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  {copied ? "Copied!" : "Copy Invite Link / Token"}
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-theme-border bg-elevated/50 p-6 text-center text-xs text-muted">
                {generatingQr
                  ? "QR কোড তৈরি হচ্ছে..."
                  : "QR কোড পাওয়া যায়নি"}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Scan or Enter Token */}
        {activeTab === "scan" && (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-theme-border bg-elevated/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-main">
                  ক্যামেরা দিয়ে QR স্ক্যান:
                </span>
                {!scanningActive ? (
                  <button
                    type="button"
                    onClick={() => void startCameraScanner()}
                    className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
                  >
                    Start Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void stopCameraScanner()}
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
                  >
                    Stop Camera
                  </button>
                )}
              </div>

              <div
                id={scannerContainerId}
                className={`mt-3 overflow-hidden rounded-xl ${
                  scanningActive
                    ? "min-h-[220px] border border-theme-border"
                    : "hidden"
                }`}
              />
            </div>

            <div className="space-y-2 rounded-xl border border-theme-border bg-elevated/70 p-3">
              <label
                htmlFor="manual-qr-token"
                className="block text-xs font-medium text-text-main"
              >
                অথবা Invite Token / Link পেস্ট করুন:
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-qr-token"
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="HTQR-... অথবা humantech://join-home?token=..."
                  className="flex-1 rounded-xl border border-theme-border bg-card px-3 py-2 text-xs text-text-main placeholder:text-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleJoinByToken(manualToken)}
                  disabled={joining}
                  className="rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                >
                  {joining ? "Joining..." : "Join"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Members & Remove */}
        {activeTab === "members" && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>মোট মেম্বার: {members.length}</span>
              <button
                type="button"
                onClick={() => void fetchMembers()}
                className="rounded-lg border border-theme-border bg-elevated px-2.5 py-1 font-medium text-text-main transition hover:border-accent/40"
              >
                Refresh
              </button>
            </div>

            {loadingMembers ? (
              <div className="rounded-xl border border-theme-border bg-elevated/50 p-6 text-center text-xs text-muted">
                মেম্বার লিস্ট লোড হচ্ছে...
              </div>
            ) : members.length === 0 ? (
              <div className="rounded-xl border border-theme-border bg-elevated/50 p-6 text-center text-xs text-muted">
                কোনো মেম্বার পাওয়া যায়নি।
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {members.map((member) => {
                  const isOwner = member.role?.toLowerCase() === "owner";
                  return (
                    <div
                      key={`${member.id}-${member.user_id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-theme-border bg-elevated/70 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text-main">
                          {member.name || member.email || member.user_id}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {member.email ? `${member.email} • ` : ""}
                          Role:{" "}
                          <span className="font-semibold text-accent uppercase">
                            {member.role}
                          </span>
                        </p>
                      </div>

                      {!isOwner && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(member.user_id)}
                          disabled={removingUserId === member.user_id}
                          className="shrink-0 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          {removingUserId === member.user_id
                            ? "Removing..."
                            : "Remove"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};