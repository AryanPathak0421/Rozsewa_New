import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Toaster } from "@/components/ui/toaster";
import { toast } from "@/hooks/use-toast";

describe("popup messages can be closed", () => {
  it.each([undefined, "destructive"])("shows a working cross (variant: %s)", async (variant) => {
    render(<Toaster />);
    act(() => { toast({ title: "Welcome back", variant }); });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("Welcome back")).toBeNull());
  });

  it("does not hide the cross on success and info popups", () => {
    const css = readFileSync("src/index.css", "utf8");
    expect(css).not.toMatch(/data-close-button[^{}]*\{[^}]*display:\s*none/);
  });
});
