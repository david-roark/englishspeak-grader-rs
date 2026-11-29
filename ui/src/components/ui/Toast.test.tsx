import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

function ToastHarness() {
  const toast = useToast();
  return (
    <div>
      <button
        type="button"
        onClick={() => toast.success("Lưu thành công", "Hoàn tất")}
      >
        ShowSuccess
      </button>
      <button
        type="button"
        onClick={() => toast.error("Không thể kết nối")}
      >
        ShowError
      </button>
    </div>
  );
}

describe("ToastProvider & useToast", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders success and error toasts and supports manual dismiss", () => {
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText("ShowSuccess"));
    expect(screen.getByRole("status")).toHaveTextContent("Hoàn tất");
    expect(screen.getByRole("status")).toHaveTextContent("Lưu thành công");

    fireEvent.click(screen.getByText("ShowError"));
    expect(screen.getByRole("alert")).toHaveTextContent("Không thể kết nối");

    const closeBtns = screen.getAllByLabelText("Đóng thông báo");
    fireEvent.click(closeBtns[0]);
    expect(screen.queryByText("Lưu thành công")).not.toBeInTheDocument();
  });

  it("auto-dismisses toast after timeout", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText("ShowSuccess"));
    expect(screen.getByText("Lưu thành công")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3600);
    });
    expect(screen.queryByText("Lưu thành công")).not.toBeInTheDocument();
  });
});
