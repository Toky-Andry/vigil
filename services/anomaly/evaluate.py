"""Export the same event-based evaluation as the Vigil dashboard."""

import argparse
import json
import os

import httpx
from local_config import internal_token


def display(value, spec, suffix=""):
    return "—" if value is None else f"{value:{spec}}{suffix}"


def main() -> None:
    parser = argparse.ArgumentParser(description="Évaluer les méthodes de détection Vigil")
    parser.add_argument("--format", choices=("text", "json", "csv"), default="text")
    args = parser.parse_args()
    token = internal_token()
    if len(token) < 32:
        parser.error("VIGIL_INTERNAL_TOKEN doit contenir au moins 32 caractères")
    api = os.getenv("VIGIL_API_URL", "http://127.0.0.1:4000").rstrip("/")
    response = httpx.get(f"{api}/internal/v1/evaluations/summary",
                         headers={"x-vigil-internal-token": token}, timeout=20)
    response.raise_for_status()
    summary = response.json()
    if not summary["experiment_count"]:
        parser.error("Aucune expérience terminée n'est enregistrée")

    result = {}
    for method, stats in summary["methods"].items():
        values = dict(stats)
        values["experiments"] = values.pop("eligible_experiments")
        values["incidents_in_windows"] = values.pop("detections_in_windows")
        result[method] = values
    if args.format == "json":
        print(json.dumps(result, indent=2, ensure_ascii=False))
        return
    if args.format == "csv":
        print("method,detected_experiments,experiments,recall,event_precision,false_alerts_per_day,mean_detection_delay_s")
        for method, values in result.items():
            print(
                f"{method},{values['detected_experiments']},{values['experiments']},"
                f"{values['recall'] if values['recall'] is not None else ''},"
                f"{values['event_precision'] if values['event_precision'] is not None else ''},"
                f"{values['false_alerts_per_day'] if values['false_alerts_per_day'] is not None else ''},"
                f"{values['mean_detection_delay_s'] if values['mean_detection_delay_s'] is not None else ''}"
            )
        return
    print("Méthode     Essais détectés   Rappel   Précision   Non attribués/jour-serveur   Délai moyen")
    for method, values in result.items():
        hits = f"{values['detected_experiments']}/{values['experiments']}"
        print(f"{method:<11} {hits:<17} {display(values['recall'], '.1%'):<8} "
              f"{display(values['event_precision'], '.1%'):<11} "
              f"{display(values['false_alerts_per_day'], '.2f'):<28} "
              f"{display(values['mean_detection_delay_s'], '.1f', ' s')}")


if __name__ == "__main__":
    main()
