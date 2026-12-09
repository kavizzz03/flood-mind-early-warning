'use client';

import {
  BarController, BarElement, CategoryScale, Chart as ChartJS, Filler, Legend,
  LineController, LineElement, LinearScale, PointElement, Tooltip,
} from 'chart.js';

// Register once; importing this module anywhere in a client component is enough.
ChartJS.register(
  BarController, BarElement, LineController, LineElement, PointElement,
  CategoryScale, LinearScale, Filler, Legend, Tooltip,
);

export { ChartJS };
