"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorStore } from "@/lib/kinetic/editor/store";
import { saveVenue } from "@/app/(kinetic)/studio/[projectId]/actions";

type SaveStatus = "saved" | "pending" | "saving" | "failed";
const DEBOUNCE_MS = 850;

export function useAutosave(store: EditorStore, projectId: string, updatedAt: string) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const saved = useRef(store.getState().venue);
  const version = useRef(updatedAt);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);
  const queued = useRef(false);
  const mounted = useRef(false);

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const save = useCallback(async () => {
    clearTimer();
    if (running.current) { queued.current = true; return; }
    if (store.getState().venue === saved.current) { setStatus("saved"); return; }
    running.current = true;
    try {
      do {
        queued.current = false;
        const snapshot = store.getState().venue;
        if (snapshot === saved.current) break;
        if (mounted.current) { setStatus("saving"); setMessage(""); }
        const result = await saveVenue(projectId, snapshot, version.current);
        if (!result.ok) {
          queued.current = false;
          clearTimer();
          if (mounted.current) { setStatus("failed"); setMessage(result.message); }
          return;
        }
        version.current = result.updatedAt;
        saved.current = snapshot;
        // Edits made while writing must be saved too, in order.
        if (store.getState().venue !== snapshot) queued.current = true;
      } while (queued.current && mounted.current);
      if (mounted.current) setStatus(store.getState().venue === saved.current ? "saved" : "pending");
    } catch {
      queued.current = false;
      clearTimer();
      if (mounted.current) { setStatus("failed"); setMessage("Save request failed. Your edits are still in this tab. Retry Save."); }
    } finally { running.current = false; }
  }, [store, projectId, clearTimer]);

  useEffect(() => {
    mounted.current = true;
    const unsub = store.subscribe((state, prev) => {
      if (state.venue === prev.venue) return;
      clearTimer();
      if (running.current) { queued.current = true; return; }
      if (state.venue === saved.current) { setStatus("saved"); setMessage(""); return; }
      setStatus("pending");
      setMessage("");
      timer.current = setTimeout(() => { void save(); }, DEBOUNCE_MS);
    });
    const dirty = () => running.current || store.getState().venue !== saved.current;
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty()) { event.preventDefault(); event.returnValue = ""; } };
    const guardLink = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (anchor.href !== window.location.href && dirty() && !window.confirm("There are unsaved venue edits. Leave anyway?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", guardLink, true);
    return () => {
      mounted.current = false;
      unsub();
      clearTimer();
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", guardLink, true);
    };
  }, [store, save, clearTimer]);
  return { status, message, save };
}
