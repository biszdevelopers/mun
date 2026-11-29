// The shared progress bar owns loading UI, including streamed server work.
export default function Loading() {
  return <span hidden data-page-loading="true" />;
}
