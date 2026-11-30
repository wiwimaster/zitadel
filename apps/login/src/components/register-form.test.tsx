import { registerUser } from "@/lib/actions/register";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { create } from "@zitadel/client";
import { LegalAndSupportSettingsSchema } from "@zitadel/proto/zitadel/settings/v2/legal_settings_pb";
import { LoginSettingsSchema, PasskeysType } from "@zitadel/proto/zitadel/settings/v2/login_settings_pb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { RegisterForm } from "./register-form";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/lib/actions/register", () => ({
  registerUser: vi.fn(),
}));

vi.mock("@/lib/actions/flow", () => ({
  handleServerActionResponse: vi.fn(),
}));

vi.mock("@/lib/client-utils", () => ({
  handleServerActionResponse: vi.fn(),
}));

const defaultLegal = create(LegalAndSupportSettingsSchema, {});

async function fillAndSubmit(getByTestId: (id: string) => HTMLElement) {
  fireEvent.change(getByTestId("firstname-text-input"), { target: { value: "Jane" } });
  fireEvent.change(getByTestId("lastname-text-input"), { target: { value: "Doe" } });
  fireEvent.change(getByTestId("email-text-input"), { target: { value: "jane@example.com" } });

  const submit = getByTestId("submit-button");
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
}

describe("RegisterForm", () => {
  beforeEach(() => {
    push.mockClear();
    vi.mocked(registerUser).mockReset();
  });

  afterEach(cleanup);

  test("should autofocus the firstname input on mount", () => {
    const { getByTestId } = render(<RegisterForm legal={defaultLegal} organization="org-1" idpCount={0} />);
    expect(getByTestId("firstname-text-input")).toHaveFocus();
  });

  test("should not render a method chooser and continue with password when local authentication and passkeys are allowed", async () => {
    const loginSettings = create(LoginSettingsSchema, {
      allowLocalAuthentication: true,
      passkeysType: PasskeysType.ALLOWED,
    });

    const { container, getByTestId, queryByTestId } = render(
      <RegisterForm legal={defaultLegal} organization="org-1" loginSettings={loginSettings} idpCount={0} />,
    );

    expect(queryByTestId("passkey-radio")).not.toBeInTheDocument();
    expect(queryByTestId("password-radio")).not.toBeInTheDocument();
    expect(container.querySelector('[data-i18n-key="register.selectMethod"]')).toBeNull();

    await fillAndSubmit(getByTestId);

    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(push.mock.calls[0][0]).toMatch(/^\/register\/password\?/);
    expect(push.mock.calls[0][0]).toContain("email=jane%40example.com");
    expect(registerUser).not.toHaveBeenCalled();
  });

  test("should register without password via passkey flow when local authentication is not allowed", async () => {
    vi.mocked(registerUser).mockResolvedValue(undefined as any);

    const loginSettings = create(LoginSettingsSchema, {
      allowLocalAuthentication: false,
      passkeysType: PasskeysType.ALLOWED,
    });

    const { getByTestId } = render(
      <RegisterForm legal={defaultLegal} organization="org-1" loginSettings={loginSettings} idpCount={0} />,
    );

    await fillAndSubmit(getByTestId);

    await waitFor(() => expect(registerUser).toHaveBeenCalledTimes(1));
    expect(registerUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "jane@example.com",
        firstName: "Jane",
        lastName: "Doe",
        organization: "org-1",
      }),
    );
    expect(push).not.toHaveBeenCalled();
  });
});
