/**
 * The AROMAN logo, redrawn as vectors from the supplied logo.png: the hexagon,
 * the ribbon that makes an A, and the drop. One colour here, so that the only
 * colour on the page stays the visitor's own scent. The file in
 * public/brand/aroman-mark.svg keeps the original pink and purple.
 */
const HEXAGON = "M659.7 365.5A54 54 0 0 1 706.5 338.5L1260.5 338.5A54 54 0 0 1 1307.3 365.5L1588.7 853.0A54 54 0 0 1 1588.7 907.0L1307.3 1394.5A54 54 0 0 1 1260.5 1421.5L706.5 1421.5A54 54 0 0 1 659.7 1394.5L378.3 907.0A54 54 0 0 1 378.3 853.0Z";
const RIBBON = "M668 1366C797 1172 914 1006 973 835C995 765 1026 620 1026 545C1026 470 990 407 930 407C870 407 808.5 470 808.5 545C808.5 625 890 740 958 840C1090 1030 1205 1181 1330 1349";
const DROP = "M982 972C990 1012 1026 1050 1026 1094C1026 1127 1006 1150 982 1150C958 1150 938 1127 938 1094C938 1050 974 1012 982 972Z";
const WORDMARK = "M406.8 1566.3L428.6 1566.3L521.7 1796.1L487.6 1796.1L417.2 1625.3L346.8 1796.1L312.6 1796.1ZM535.2 1566.3H625.3A80.7 81.3 0 0 1 656.3 1722.6L706.0 1796.1H668.7L623.2 1728.8H569.4V1796.1H535.2V1700.8H625.3A46.6 53.3 0 0 0 625.3 1594.2H535.2ZM718.4 1678.1A117.0 118.0 0 1 1 952.4 1678.1A117.0 118.0 0 1 1 718.4 1678.1ZM752.6 1678.1A82.8 90.1 0 1 0 918.2 1678.1A82.8 90.1 0 1 0 752.6 1678.1ZM964.8 1566.3L1006.2 1566.3L1084.9 1740.2L1160.5 1566.3L1206.0 1566.3L1206.0 1796.1L1171.8 1796.1L1171.8 1625.3L1095.2 1796.1L1075.6 1796.1ZM964.8 1692.6L999.0 1692.6L999.0 1796.1L964.8 1796.1ZM1312.6 1566.3L1334.4 1566.3L1427.5 1796.1L1393.4 1796.1L1323.0 1625.3L1252.6 1796.1L1218.4 1796.1ZM1442.0 1566.3L1483.4 1566.3L1605.6 1749.5L1605.6 1566.3L1639.8 1566.3L1639.8 1796.1L1599.4 1796.1ZM1442.0 1694.6L1476.2 1694.6L1476.2 1796.1L1442.0 1796.1Z";

function Mark() {
  return (
    <>
      <path d={HEXAGON} fill="none" stroke="currentColor" strokeWidth="55" />
      <path d={RIBBON} fill="none" stroke="currentColor" strokeWidth="58" />
      <path d={DROP} fill="currentColor" />
    </>
  );
}

export const LogoMark = () => (
  <svg className="mark" viewBox="335 311 1297 1138" aria-hidden="true">
    <Mark />
  </svg>
);

export const LogoFull = () => (
  <svg className="lockup" viewBox="303 300 1348 1510" role="img" aria-label="آرومان">
    <Mark />
    <path d={WORDMARK} fill="currentColor" />
  </svg>
);
