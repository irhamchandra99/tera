/** Message box for errors, info, and success. Display only. */
export interface NoticeProps {
  kind: "error" | "info" | "success";
  message: string;
  testId?: string;
}

export function Notice({ kind, message, testId }: NoticeProps) {
  return (
    <p className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"} data-testid={testId ?? `notice-${kind}`}>
      {message}
    </p>
  );
}
