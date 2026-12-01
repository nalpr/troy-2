/** The tagged reason a final-beast rejection carries (AttachmentRejected, OccupancyRejected, ...). */
export const reasonOf = (error: unknown): string => {
  const e = error as { reason?: unknown; _tag?: string } | undefined;
  return typeof e?.reason === "string" ? e.reason : (e?._tag ?? "conflict");
};
