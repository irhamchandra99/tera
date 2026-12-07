/** Per-channel summary for the month (SPEC 16.3). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { ChannelLine } from "@/lib/metrics/series";

export function ChannelTable({ lines }: { lines: ChannelLine[] }) {
  return (
    <section className="channel-summary" data-testid="channel-summary">
      <h2>{T.dashboard.channelTitle}</h2>
      <table>
        <thead>
          <tr>
            <th>{T.dashboard.channel}</th>
            <th>{T.dashboard.metricIn}</th>
            <th>{T.dashboard.metricOut}</th>
            <th>{T.summary.totalPrive}</th>
            <th>{T.dashboard.channelNet}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.channel} data-testid="channel-row" data-channel={l.channel}>
              <td>{T.channels[l.channel]}</td>
              <td className="amount">{formatRupiah(l.totalIn)}</td>
              <td className="amount">{formatRupiah(l.totalOut)}</td>
              <td className="amount">{formatRupiah(l.totalPrive)}</td>
              <td className={`amount${l.net < 0 ? " negative" : ""}`}>{formatRupiah(l.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
