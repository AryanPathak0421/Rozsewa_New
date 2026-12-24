import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { useScrollLock } from "@/lib/scrollLock";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";

vi.mock("@/context/SocketContext", () => ({ useSocket: () => ({ socket: null }) }));
vi.mock("@/lib/api", () => ({ default: { get: async () => ({ data: [] }), post: async () => ({ data: {} }), patch: async () => ({ data: {} }) } }));
const { default: ChatModal } = await import("@/components/ChatModal");
const { default: AuthContext } = await import("@/context/AuthContext");
const { default: ForgotPasswordModal } = await import("@/modules/user/components/ForgotPasswordModal");
Element.prototype.scrollIntoView = () => {};

const held = () => getComputedStyle(document.body).overflow === "hidden" || document.body.hasAttribute("data-scroll-locked");
const KINDS = {
  Dialog: [Dialog, DialogContent, DialogTitle, DialogDescription],
  AlertDialog: [AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription],
  Sheet: [Sheet, SheetContent, SheetTitle, SheetDescription],
};

describe("the page scrolls again when nothing is open", () => {
  afterEach(() => { cleanup(); document.body.removeAttribute("style"); });

  it.each(Object.keys(KINDS))("%s holds the page only while it is open", (kind) => {
    const [Root, Content, Title, Description] = KINDS[kind];
    const ui = (open) => <Root open={open}><Content><Title>T</Title><Description>D</Description></Content></Root>;
    const { rerender } = render(ui(false));
    expect(held()).toBe(false);
    rerender(ui(true));
    expect(screen.getByText("T")).toBeTruthy();
    expect(held()).toBe(true);
    rerender(ui(false));
    expect(held()).toBe(false);
  });

  // It is always on the login page, closed. Holding the page there too left
  // the Sign Up form stuck.
  it("Forgot Password holds the page only while it is open", () => {
    const ui = (open) => <ForgotPasswordModal open={open} onClose={() => {}} />;
    const { rerender } = render(ui(false));
    expect(held()).toBe(false);
    rerender(ui(true));
    expect(held()).toBe(true);
    rerender(ui(false));
    expect(held()).toBe(false);
  });

  it("a popup opened over the chat, closed after it, does not leave the page stuck", () => {
    const Popup = ({ open }) => { useScrollLock(open); return null; };
    const ui = (chat, popup) => (
      <AuthContext.Provider value={{ user: { _id: "u1" } }}>
        <ChatModal isOpen={chat} onClose={() => {}} bookingId="b1" userType="provider" recipientName="A" /><Popup open={popup} />
      </AuthContext.Provider>
    );
    const { rerender } = render(ui(false, false));
    rerender(ui(true, false)); expect(held()).toBe(true);
    rerender(ui(true, true)); expect(held()).toBe(true);
    rerender(ui(false, true)); expect(held()).toBe(true);
    rerender(ui(false, false)); expect(held()).toBe(false);
  });

  it("only lib/scrollLock touches the page's overflow, so locks cannot undo each other", () => {
    const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));
    const direct = files(path.resolve("src")).filter((f) => /\.jsx?$/.test(f) && !/scrollLock|[\\/]test[\\/]/.test(f) && /body\.style\.overflow/.test(fs.readFileSync(f, "utf8")));
    expect(direct.map((f) => path.basename(f))).toEqual([]);
  });
});
