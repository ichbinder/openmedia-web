import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { CreateAccount } from "./create-account";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => mockFetch.mockReset());
afterEach(() => cleanup());
afterAll(() => vi.unstubAllGlobals());

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Anna" } });
  fireEvent.change(screen.getByLabelText("E-Mail"), { target: { value: "anna@example.de" } });
  fireEvent.change(screen.getByLabelText(/Passwort/), { target: { value: "geheim123" } });
  fireEvent.click(screen.getByRole("button", { name: "Konto anlegen" }));
}

describe("CreateAccount", () => {
  it("sends the account to the admin route and empties the form", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ user: { id: "u1", email: "anna@example.de", name: "Anna" } }),
    });
    render(<CreateAccount />);

    fillAndSubmit();

    expect(await screen.findByRole("status")).toHaveTextContent("Konto für anna@example.de angelegt.");
    expect(mockFetch).toHaveBeenCalledWith("/api/backend/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Anna", email: "anna@example.de", password: "geheim123" }),
    });
    expect(screen.getByLabelText("E-Mail")).toHaveValue("");
  });

  it("shows the API error and keeps the input", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "Ein Konto mit dieser E-Mail existiert bereits." }),
    });
    render(<CreateAccount />);

    fillAndSubmit();

    expect(await screen.findByRole("alert")).toHaveTextContent("Ein Konto mit dieser E-Mail existiert bereits.");
    expect(screen.getByLabelText("E-Mail")).toHaveValue("anna@example.de");
  });

  it("shows a general error when the answer is not JSON (e.g. a 502 page)", async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, json: async () => Promise.reject(new SyntaxError("<html>")) });
    render(<CreateAccount />);

    fillAndSubmit();

    expect(await screen.findByRole("alert")).toHaveTextContent("Konto konnte nicht angelegt werden.");
  });
});
