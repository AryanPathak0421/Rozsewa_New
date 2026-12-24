import { describe, it, expect, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import PickerField from "@/modules/user/components/PickerField";

const cars = ["Ambassador", "Ashok Leyland", "Audi", "BYD", "Bentley", "Citroen", "Dodge", "Lotus", "Tesla", "BMW"];
let value;
const Field = (props) => {
  const [v, set] = useState(props.start || ""); value = v;
  return <PickerField label="Sub Category" placeholder="Select Sub Category" options={cars} value={v} onChange={set} {...props} />;
};
const openIt = () => fireEvent.click(screen.getByRole("button", { name: /^Sub Category:/ }));
const names = () => screen.queryAllByRole("option").map((o) => o.textContent);

describe("choosing from a list on the ad form", () => {
  afterEach(cleanup);

  it("opens our own list, takes the choice and closes", async () => {
    render(<Field required />);
    openIt();
    expect(names()).toEqual(cars);
    fireEvent.click(screen.getByRole("option", { name: "Tesla" }));
    expect(value).toBe("Tesla");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    openIt();
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("Tesla");
  });

  it("finds a name in a long list, and says when there is none", () => {
    render(<Field required />);
    openIt();
    const box = screen.getByRole("textbox", { name: /search/i });
    fireEvent.change(box, { target: { value: " bm " } });
    expect(names()).toEqual(["BMW"]);
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText(/Nothing found/)).toBeTruthy();
  });

  it("has no search for a short list", () => {
    render(<Field options={["New", "Good"]} />);
    openIt();
    expect(screen.queryByRole("textbox", { name: /search/i })).toBeNull();
  });

  it("still stops the form when a needed choice is missing", () => {
    const { container } = render(<form><Field required /></form>);
    expect(container.querySelector("form").checkValidity()).toBe(false);
    openIt();
    fireEvent.click(screen.getByRole("option", { name: "Audi" }));
    expect(container.querySelector("form").checkValidity()).toBe(true);
  });

  it("only a choice that is not needed can be cleared", () => {
    const { unmount } = render(<Field start="Audi" />);
    openIt();
    fireEvent.click(screen.getByRole("option", { name: "Clear selection" }));
    expect(value).toBe("");
    unmount();
    render(<Field start="Audi" required />);
    openIt();
    expect(screen.queryByRole("option", { name: "Clear selection" })).toBeNull();
  });
});
