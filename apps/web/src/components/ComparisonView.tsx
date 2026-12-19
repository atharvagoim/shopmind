export interface ComparisonData {
  productType: string;
  sameType: boolean;
  typeNote: string;
  products: { name: string; type: string; pros: string[]; cons: string[]; chooseIf: string }[];
  points: { point: string; whyItMatters: string; values: string[]; winner: number | null; reason: string }[];
  winner: number | null;
  verdict: string;
  wins: number[];
  specsRead: number;
}

export default function ComparisonView({ data }: { data: ComparisonData }) {
  const best = data.winner == null ? null : data.products[data.winner];
  return (
    <div className="comparison">
      <div className="verdict-box">
        <h3>{best ? `Better choice: ${best.name}` : "It depends on what you need"}</h3>
        <p>{data.verdict}</p>
      </div>

      {!data.sameType && <div className="notice">These are different types of product. {data.typeNote}</div>}

      <h4>Point by point{data.productType && ` — ${data.productType}`}</h4>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Point</th>
              {data.products.map((p, k) => <th key={k}>{p.name}<br /><span className="muted">{p.type} · wins {data.wins[k]}</span></th>)}
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {data.points.map((row) => (
              <tr key={row.point}>
                <th>{row.point}<br /><span className="muted">{row.whyItMatters}</span></th>
                {row.values.map((v, k) => <td key={k} className={row.winner === k ? "best" : ""}>{row.winner === k && "✔ "}{v}</td>)}
                <td>{row.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sides">
        {data.products.map((p, k) => (
          <div key={k} className={`side${data.winner === k ? " winner" : ""}`}>
            <h4>{p.name}</h4>
            {p.chooseIf && <p><strong>Choose this if:</strong> {p.chooseIf}</p>}
            <ul>
              {p.pros.map((x) => <li key={x} className="pro">{x}</li>)}
              {p.cons.map((x) => <li key={x} className="con">{x}</li>)}
            </ul>
          </div>
        ))}
      </div>

      <p className="muted">
        AI analysis of {data.specsRead ? `listing details and specs from ${data.specsRead} product page(s)` : "the details you supplied"}.
        Specs are sellers' claims; check anything important before buying.
      </p>
    </div>
  );
}
