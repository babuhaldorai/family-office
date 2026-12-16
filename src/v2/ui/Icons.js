// Icons from the Figma design (Dec 2026). The drawings are the design's own;
// the colour follows the text colour, so one icon serves active and inactive.
import React from 'react';

const P = {
  home: 'M6 14V10H10V14M2 8L8 3L14 8V14H2V8Z',
  tea: 'M3 13C3 6 8 4 14 3C13 10 10 14 4 13M3 14L10 7',
  rentals: 'M3 14V4H13V14M6 7H7M9 7H10M6 10H7M9 10H10M2 14H14',
  homes: 'M6 14V10H10V14M2 8L8 3L14 8V14H2V8Z',
  reports: 'M3 13V9M8 13V4M13 13V7M2 14H14',
  settings: 'M2 5H14M2 11H14M6 3V7M10 9V13',
  insights: 'M8 2L9.4 6.6L14 8L9.4 9.4L8 14L6.6 9.4L2 8L6.6 6.6L8 2Z',
  bin: 'M2.5 4H13.5M6 4V2H10V4M12 4L11.3 14H4.7L4 4M6.5 7V11.5M9.5 7V11.5',
  photo: 'M2 5H5L6 3H10L11 5H14V13H2V5ZM10 9C10 8.46957 9.78929 7.96086 9.41421 7.58579C9.03914 7.21071 8.53043 7 8 7C7.46957 7 6.96086 7.21071 6.58579 7.58579C6.21071 7.96086 6 8.46957 6 9C6 9.53043 6.21071 10.0391 6.58579 10.4142C6.96086 10.7893 7.46957 11 8 11C8.53043 11 9.03914 10.7893 9.41421 10.4142C9.78929 10.0391 10 9.53043 10 9Z',
};
const WEIGHT = { bin: 1.2, photo: 1.2 };

export function Icon({ name, size = 16, title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      <path d={P[name]} stroke="currentColor" strokeWidth={WEIGHT[name] || 1.35} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// the leaf in its pale badge, beside "Family Office"
export const LeafBadge = () => (
  <span className="v2-leaf" aria-hidden="true">
    <svg width="17" height="17" viewBox="0 0 17 17" fill="none">
      <path d="M3.1875 13.8125C3.6125 7.4375 6.375 4.25 13.8125 3.1875C13.3875 8.5 10.9438 12.75 4.25 12.75M3.1875 14.875L10.625 7.4375" stroke="#172D25" strokeWidth="1.43438" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
);
