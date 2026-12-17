"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Building2, ChevronLeft, ChevronRight, X, RotateCcw, Play } from "lucide-react";
import { regions, type Region } from "@/lib/regions";
import type { Locale } from "@/lib/landing-copy";
import views from "@/lib/views.json";
import styles from "./visit.module.css";

const CityModel = dynamic(() => import("./city-model"), { ssr: false });

const Skyline = dynamic(() => import("./skyline"), { ssr: false,
  loading: () => <div className={styles.loading} role="status">Vigil 3D…</div>,
});

type Props = {
  locale: Locale;
  region: Region;
  metrics?: { server: string; cpu: number; ram: number; disk: number; critical: boolean };
  onExit: () => void;
  film?: boolean;
};

export function VisitButton(props: Omit<Props, "onExit">) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={styles.enter} onClick={() => setOpen(true)}>
      <Building2 size={16} />{props.locale === "fr" ? "Explorer" : "Explore"} {props.region.city[props.locale]} <ArrowRight size={15} />
    </button>
    {open && <CityVisit {...props} onExit={() => setOpen(false)} />}
  </>;
}

export function CityVisit({ locale, region, metrics, onExit, film }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [place, setPlace] = useState(region);
  const [level, setLevel] = useState(0);
  const [reset, setReset] = useState(0);
  const [watch, setWatch] = useState(Boolean(film));
  const en = locale === "en";
  const levels = en ? ["Skyline", "Street", "Server room"] : ["Panorama", "Rue", "Salle serveurs"];
  const data = region === place && metrics ? metrics : { ...place, critical: false };
  const city = place.city[locale];
  const photos = views[place.name as Exclude<keyof typeof views, "room">];
  const photo = level === 2 ? views.room : photos[level];
  const [failedCity, setFailedCity] = useState("");
  const district = photos[0].file.split("/").pop()!.replace(".webp", "");
  const model = level !== 2 && failedCity !== district;

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.dispatchEvent(new Event("vigil-visit"));
    return () => {
      node.close();
      document.body.style.overflow = old;
      document.dispatchEvent(new Event("vigil-visit"));
    };
  }, []);

  function tour(next: number) {
    setWatch(false);
    setLevel(next);
    setReset(n => n + 1);
  }
  function change(delta: number) {
    // Keep arrow navigation active when the focused street control disappears.
    dialog.current?.focus({ preventScroll: true });
    setPlace(regions[(regions.indexOf(place) + delta + regions.length) % regions.length]);
    tour(0);
  }
  return (
    <dialog ref={dialog} data-visit className={styles.visit} aria-label={en ? "Virtual city tour" : "Visite virtuelle"} onCancel={onExit}
      onKeyDown={e => {
        if (e.target instanceof HTMLVideoElement) return;
        if (e.key === "ArrowRight") change(1);
        if (e.key === "ArrowLeft") change(-1);
      }}>
      <div className={styles.scene}>
        {watch ? <video className={styles.movie} controls playsInline muted autoPlay loop src="/flight.mp4" poster="/flight.jpg" />
          : model ? <CityModel city={district} level={level} reset={reset} en={en}
              enter={() => tour(level + 1)} fallback={() => setFailedCity(district)} />
          : <Skyline photo={photo} en={en} level={level} reset={reset} enter={() => tour(level === 2 ? 0 : level + 1)} />}
      </div>
      <div className={styles.top}>
        <div className={styles.position}>
          <small>{watch ? (en ? "Higgsfield film · real city" : "Film Higgsfield · ville réelle") : `Vigil / ${en ? "Simulated data" : "Données simulées"}`}</small>
          {watch ? <h2>{en ? "Night flight" : "Survol nocturne"}</h2> :
            <div className={styles.nav}>
              <button onClick={() => change(-1)} aria-label={en ? "Previous city" : "Ville précédente"}><ChevronLeft /></button>
              <h2 aria-live="polite">{city}</h2>
              <button onClick={() => change(1)} aria-label={en ? "Next city" : "Ville suivante"}><ChevronRight /></button>
            </div>}
        </div>
        <button aria-label={en ? "Close" : "Fermer"} onClick={onExit}><X /></button>
      </div>
      <div className={styles.bottom}>
        {!watch && <>
          <div className={styles.credit}>
            {model ? <>
              <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>
              {" · "}<a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>
              {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
              {" · "}<a href={`/districts/${district}.json`} download>ODbL</a>
            </> : <>
            {level !== 2 && (en ? "Photo fallback · " : "Vue photo de secours · ")}
            {level === 2 && (en ? "CERN reference photo · " : "Photo d’illustration du CERN · ")}
            <a href={photo.source} target="_blank" rel="noopener noreferrer">© {photo.author}</a>
            {" · "}<a href={photo.link} target="_blank" rel="noopener noreferrer">{photo.license}</a>
            {en ? " · Resized WebP" : " · WebP redimensionné"}
            </>}
          </div>
          <div className={styles.readout} data-alert={data.critical}>
            <b>{data.server}</b>
            <span>CPU {Math.round(data.cpu)}%</span><span>RAM {Math.round(data.ram)}%</span>
            <span>{en ? "Disk" : "Disque"} {Math.round(data.disk)}%</span>
          </div>
          <p>{en ? "Drag to explore · Scroll to zoom" : "Glissez pour explorer · Molette pour zoomer"}</p>
        </>}
        <div className={styles.controls}>
          {!watch && <>
            {levels.map((label, i) => <button key={label} aria-pressed={i === level} onClick={() => tour(i)}>{label}</button>)}
            <button aria-label={en ? "Play video" : "Lire la vidéo"} onClick={() => setWatch(true)}><Play size={16} /></button>
          </>}
          <button className={styles.next} onClick={() => tour(watch || level === 2 ? 0 : level + 1)}>
            {watch ? (en ? "Explore in 3D" : "Explorer en 3D") : level === 2 ? (en ? "Back to skyline" : "Revenir au panorama") : level ? (en ? "Enter the server room" : "Entrer dans la salle") : (en ? "Explore street level" : "Explorer la rue")}
            {level === 2 && !watch ? <RotateCcw size={16} /> : <ArrowRight size={16} />}
          </button>
        </div>
      </div>
    </dialog>
  );
}
