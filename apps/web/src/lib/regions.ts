import { DEMO_SERVERS } from "./experience-data";

const coordinates = [
  [50.11, 8.68], [40.71, -74], [-23.55, -46.63], [-33.87, 151.21],
  [1.35, 103.82], [35.68, 139.69], [19.08, 72.88], [48.86, 2.35],
];

export const regions = DEMO_SERVERS.map((server, i) => ({
  name: server.city.fr, city: server.city, server: server.name, lat: coordinates[i][0], lon: coordinates[i][1],
  cpu: server.baseCpu, ram: server.baseRam, disk: server.baseDisk,
})).concat([
  { name: "Londres", city: { fr: "Londres", en: "London" }, server: "db-london-02", lat: 51.51, lon: -0.13, cpu: 38, ram: 60, disk: 53 },
  { name: "Berlin", city: { fr: "Berlin", en: "Berlin" }, server: "files-berlin-03", lat: 52.52, lon: 13.41, cpu: 44, ram: 67, disk: 68 },
]);
export type Region = (typeof regions)[number];
