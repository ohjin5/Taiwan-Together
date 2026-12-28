import { useId } from "react";
import { look, Row } from "../lib/model";
export const animals = [
  "토끼",
  "곰돌이",
  "고양이",
  "강아지",
  "판다",
  "여우",
  "햄스터",
  "펭귄",
];
export function Animal({
  type = 0,
  face = false,
  travel = false,
  outfit,
  tilt = 0,
}: {
  type?: number;
  face?: boolean;
  travel?: boolean;
  outfit?: Row;
  tilt?: number;
}) {
  const id = useId();
  const fur = [
    "#fffdfa",
    "#cf9260",
    "#ffcc8e",
    "#fff5de",
    "#fffdf8",
    "#fa9054",
    "#ffcb88",
    "#3b4051",
  ][type];
  const ink = "#41292a",
    pink = "#ff92ad",
    dark = type === 7 || type === 4;
  const [top, pants, coat, shoes, bag, hat] = (outfit || look(0, "", type % 2))
    .items;
  const glasses = outfit?.items?.[6],
    mood = outfit?.items?.[7]?.type || 0;
  const fill = travel ? (type === 0 ? "#ff81aa" : "#90c5f4") : top.color;
  const ears = [-1, 1].map((side) => (
    <g key={side} transform={side === 1 ? "" : "translate(140 0) scale(-1 1)"}>
      {type === 0 ? (
        <g transform="rotate(10 89 53)">
          <rect x="78" y="3" width="24" height="63" rx="13" fill={fur} />
          <rect
            x="85"
            y="13"
            width="10"
            height="41"
            rx="6"
            stroke="none"
            fill="#ffb7c6"
          />
        </g>
      ) : type === 2 || type === 5 ? (
        <path d="M86 45 Q116 12 117 33 L117 65" fill={fur} />
      ) : type === 3 ? (
        <ellipse
          cx="114"
          cy="63"
          rx="17"
          ry="27"
          fill="#ae6b43"
          transform="rotate(-22 114 63)"
        />
      ) : type !== 7 ? (
        <>
          <circle cx="104" cy="47" r="16" fill={dark ? ink : fur} />
          <circle
            cx="104"
            cy="47"
            r="8"
            fill={dark ? "#765b55" : type === 1 ? "#955536" : "#ffa6ae"}
            stroke="none"
          />
        </>
      ) : null}
    </g>
  ));
  return (
    <svg
      aria-label={animals[type]}
      role="img"
      viewBox={face ? "3 1 134 114" : "0 0 140 196"}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <g
          id={id}
          stroke={ink}
          strokeWidth="3.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {!face && (
            <>
              {[0, 1].map((i) => (
                <g key={i} transform={i ? "translate(140 0) scale(-1 1)" : ""}>
                  <path
                    d="M42 139L42 176Q53 185 68 178L70 141"
                    fill={pants.color}
                  />
                  <path
                    d={
                      shoes.type === 2
                        ? "M41 161H68V185H35Q30 169 41 169Z"
                        : "M41 173Q29 174 34 185Q46 190 67 185V174Z"
                    }
                    fill={shoes.color}
                  />
                  {shoes.type === 0 && (
                    <path d="M35 182H66M46 176L49 173" strokeWidth="1.7" />
                  )}
                  <path
                    d="M43 109Q14 127 23 140Q33 149 47 130"
                    fill={coat.type ? coat.color : fill}
                  />
                  <circle cx="28" cy="139" r="8" fill={fur} />
                </g>
              ))}
              {pants.type === 0 && (
                <path
                  strokeOpacity=".45"
                  strokeWidth="1.7"
                  d="M47 150L47 171M93 150L93 171M45 168H64M76 168H95"
                />
              )}
              {pants.type === 1 && (
                <path
                  d="M55 148V172M85 148V172"
                  strokeWidth="1.4"
                  opacity=".55"
                />
              )}
              {pants.type === 3 && (
                <path
                  d="M42 168H68M99 168H72M48 172H62M78 172H92"
                  strokeWidth="2.3"
                />
              )}
              {pants.type === 2 && (
                <path
                  fill={pants.color}
                  d="M41 137H99L109 165Q70 177 31 165Z"
                />
              )}
              {(travel || top.type === 4) && (
                <rect
                  x="27"
                  y="92"
                  width="86"
                  height="39"
                  rx="19"
                  fill={fill}
                />
              )}
              <path
                d="M48 95Q34 115 36 143Q66 151 104 143Q105 110 92 95Z"
                fill={fill}
              />
              {!travel && top.type === 5 && (
                <path
                  d="M43 115H97M40 124H100M40 133H100M40 141H100"
                  stroke="#fff"
                  strokeOpacity=".78"
                  strokeWidth="4"
                />
              )}
              {!travel && top.type === 2 && (
                <path
                  d="M50 116L57 123L64 116L71 123L78 116L85 123L92 116M49 126L56 133L63 126L70 133L77 126L84 133L91 126"
                  stroke="white"
                  strokeOpacity=".67"
                  fill="none"
                  strokeWidth="2"
                />
              )}
              {(top.type === 2 || top.type === 3) && (
                <path
                  strokeOpacity=".32"
                  d="M40 137Q70 143 100 137M46 140V145M53 140V145M60 141V146M67 142V147M74 142V147M81 141V146M88 141V146M95 140V145"
                  strokeWidth="2"
                />
              )}
              {top.type === 1 && (
                <path
                  d="M70 108V145M53 109L62 121L70 113L79 121L87 109"
                  fill="white"
                />
              )}
              {top.type === 4 && <path d="M61 109V123M79 109V123" />}
              {coat.type > 0 && (
                <g fill={coat.color}>
                  <path
                    d={`M49 97L64 110V${coat.type === 2 ? 165 : 148}H34L38 116ZM91 97L76 110V${coat.type === 2 ? 165 : 148}H106L102 116Z`}
                  />
                  {coat.type === 4 ? (
                    <path
                      d="M36 125L61 138M79 138L104 125M41 145H60M80 145H101"
                      strokeWidth="2.5"
                    />
                  ) : coat.type === 3 ? (
                    <path d="M37 122H64M77 122H102M35 136H64M76 136H104" />
                  ) : (
                    <path d="M43 105L56 130L58 110M97 105L84 130L82 110" />
                  )}
                </g>
              )}
              {travel ? (
                <g>
                  {type === 0 ? (
                    <>
                      <path d="M49 99L87 139" strokeWidth="6" />
                      <rect
                        x="67"
                        y="129"
                        width="34"
                        height="24"
                        rx="6"
                        fill="#ffd367"
                        transform="rotate(-10 84 140)"
                      />
                      <path d="M68 140L100 135" />
                    </>
                  ) : (
                    <>
                      <path d="M44 105L60 137M96 105L80 137" strokeWidth="5" />
                      <rect
                        x="49"
                        y="124"
                        width="43"
                        height="30"
                        rx="6"
                        fill="#50434a"
                      />
                      <rect
                        x="52"
                        y="128"
                        width="37"
                        height="11"
                        fill="#eddfcf"
                        stroke="none"
                      />
                      <circle cx="70" cy="139" r="11" fill="white" />
                      <circle cx="70" cy="139" r="6" fill="#544960" />
                      <circle
                        cx="68"
                        cy="137"
                        r="2"
                        fill="white"
                        stroke="none"
                      />
                    </>
                  )}
                </g>
              ) : (
                bag.type > 0 && (
                  <g fill={bag.color}>
                    {bag.type === 1 ? (
                      <path
                        d="M48 102L95 143"
                        strokeWidth="6"
                        stroke={bag.color}
                      />
                    ) : (
                      <path d="M92 144V108Q110 103 109 146" fill="none" />
                    )}
                    <rect
                      x={bag.type === 3 ? 95 : 80}
                      y={bag.type === 2 ? 138 : 128}
                      width="28"
                      height={bag.type === 3 ? 35 : 23}
                      rx="6"
                    />
                    <path d="M91 135H99" strokeWidth="2" />
                  </g>
                )
              )}
            </>
          )}
          <g transform={`rotate(${tilt} 70 80)`}>
            {ears}
            <path
              d="M16 72C16 42 40 31 69 31Q120 30 124 69C131 101 104 111 70 111S9 103 16 72Z"
              fill={fur}
            />
            {[6, 5, 7].includes(type) && (
              <path
                d="M23 76Q41 56 69 78Q97 54 117 76Q124 106 70 108Q18 108 23 76"
                stroke="none"
                fill="#fffcf3"
              />
            )}
            {type === 1 && (
              <ellipse
                cx="70"
                cy="84"
                rx="17"
                ry="13"
                fill="#ffe1b9"
                stroke="none"
              />
            )}
            {[47, 93].map((x) => (
              <g key={x} stroke="none">
                {type === 4 && (
                  <ellipse cx={x} cy="74" rx="13" ry="14" fill={ink} />
                )}
                {mood === 1 || (mood === 2 && x === 93) ? (
                  <path
                    d={`M${x - 6} 76q6 -9 12 0`}
                    stroke={type === 4 ? "white" : ink}
                    strokeWidth="3"
                    fill="none"
                  />
                ) : mood === 3 ? (
                  <path
                    transform={`translate(${x} 74)`}
                    d="M0 6C-18 -4 -5 -12 0 -5C5 -12 18 -4 0 6"
                    fill="#f34779"
                  />
                ) : (
                  <>
                    <ellipse
                      cx={x}
                      cy="74"
                      rx="4.3"
                      ry="5.4"
                      fill={type === 4 ? "white" : "#332021"}
                    />
                    <circle cx={x + 1} cy="72" r="1.25" fill="white" />
                  </>
                )}
                <ellipse
                  cx={x === 47 ? 35 : 105}
                  cy="85"
                  rx="8.4"
                  ry="5"
                  fill={pink}
                  opacity=".85"
                />
              </g>
            ))}
            {type === 1 || type === 3 || type === 7 ? (
              <>
                <ellipse
                  cx="70"
                  cy="80"
                  rx="5"
                  ry="3.5"
                  fill={ink}
                  stroke="none"
                />
                <path
                  d="M70 81V84M63 85Q70 92 77 85"
                  fill="none"
                  strokeWidth="2.6"
                />
              </>
            ) : (
              <path
                d="M62 81Q65 88 70 81Q75 88 78 81"
                fill="none"
                strokeWidth="2.8"
              />
            )}
            {!face && glasses?.type > 0 && (
              <g
                stroke={glasses.color}
                fill={glasses.type === 2 ? "#272233" : "none"}
                fillOpacity=".87"
                strokeWidth="3.3"
              >
                <path
                  d="M62 74Q70 69 78 74M32 72L18 67M108 72L122 67"
                  fill="none"
                />
                {[47, 93].map((x) =>
                  glasses.type === 1 ? (
                    <circle key={x} cx={x} cy="74" r="15" />
                  ) : (
                    <rect
                      key={x}
                      x={x - 15}
                      y="63"
                      width="30"
                      height="22"
                      rx={glasses.type === 2 ? 9 : 4}
                    />
                  ),
                )}
              </g>
            )}
            {type === 2 && (
              <path
                d="M14 80L27 82M15 89L27 87M126 80L113 82M125 89L113 87"
                strokeWidth="2"
              />
            )}
            {!face &&
              ((travel && type === 0) || (!travel && hat.type === 3)) && (
                <g
                  fill={travel ? "#ff6299" : hat.color}
                  transform="rotate(16 103 43)"
                >
                  <path d="M103 43Q79 20 82 48Q85 58 103 43Q126 60 122 33Q119 26 103 43Z" />
                  <circle cx="102" cy="43" r="6" />
                </g>
              )}
            {!face &&
              ((travel && type === 1) ||
                (!travel && hat.type > 0 && hat.type !== 3)) && (
                <g fill={travel ? "#fbc85f" : hat.color}>
                  <path
                    d={
                      hat.type === 2
                        ? "M23 53Q14 23 80 19Q129 20 115 54Z"
                        : "M25 54Q33 19 70 19Q109 19 116 54Z"
                    }
                  />
                  {hat.type === 1 || travel ? (
                    <path d="M55 51Q130 44 132 55Q129 63 55 57Z" />
                  ) : (
                    <rect x="22" y="45" width="96" height="14" rx="6" />
                  )}
                  <path d="M70 20Q88 27 88 47" fill="none" strokeWidth="1.5" />
                </g>
              )}
          </g>
        </g>
      </defs>
      {travel && <use href={"#" + id} className="sticker" />}
      <use href={"#" + id} />
    </svg>
  );
}
export function Pair() {
  return (
    <div className="pair" aria-hidden>
      <Animal travel tilt={-6} />
      <Animal type={1} travel tilt={7} />
      <svg className="heart" viewBox="0 0 48 46">
        <path
          d="M24 42C-21 14 14 -8 24 10C39 -7 67 17 24 42"
          fill="#ff669e"
          stroke="white"
          strokeWidth="4"
        />
      </svg>
    </div>
  );
}
