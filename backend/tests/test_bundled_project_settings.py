"""An exported (installed) backend serves the same FIN configuration the Studio sends at sign-in.

Run from backend/:   python -m unittest tests.test_bundled_project_settings
The Studio sends toBackendSettings(apiSettings) (src/lib/finSettings.ts), which adds derived history queries: the hourly energy
history and, for ADNOC, the Carbon, water and four Cost histories. The exported viewer never re-sends settings, so the export writes
that same object into backend/project.json as `backendSettings` (src/lib/projectDb.ts) and _bundled_project() prefers it.
"""
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND)
import main  # noqa: E402

REF = "p:{project}:r:"
HIS = lambda ref: f"/api/{{project}}/eval?expr=hisRead(@{REF}{ref},2026-06-01..today()%2C%7B-limit%7D)"   # noqa: E731
RAW = {   # what the Settings form saves (ADNOC): Cost and Carbon as live points only
    "finProjectName": "adnocWarsan", "dashboardSampleData": "adnoc",
    "finLivePoints": {"current_month": REF + "m-1", "carbon": REF + "co2-1", "cost_impact_hvac": REF + "c-1",
                      "cost_impact_idle": REF + "c-2", "cost_impact_imbalance": REF + "c-3", "cost_impact_pf": REF + "c-4"},
    "finEndpoints": {"energy_saving_idle_his": HIS("s-1")},
}
DERIVED = ["Hourly_Energy_Consumption_his", "Carbon_Emissions_his", "cost_impact_hvac_his", "cost_impact_idle_his",
           "cost_impact_imbalance_his", "cost_impact_pf_his"]
STUDIO = dict(RAW, finEndpoints=dict(RAW["finEndpoints"], **{k: HIS(k) for k in DERIVED}))   # the shape toBackendSettings returns


class BundledProjectSettings(unittest.TestCase):
    def bundled(self, meta):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "project.json")
            with open(path, "w", encoding="utf-8") as f:
                json.dump(meta, f)
            with mock.patch.object(main, "PROJECT_JSON", path):
                return main._bundled_project()

    def test_backend_settings_are_served_when_the_export_wrote_them(self):
        settings, project_id = self.bundled({"projectId": "p1", "apiSettings": RAW, "backendSettings": STUDIO})
        self.assertEqual(project_id, "p1")
        self.assertEqual(settings, STUDIO)
        polled = main.merge_project_settings(main.BASE_CONFIG, settings)["power_endpoints"]
        for key in DERIVED + ["energy_saving_idle_his"]:
            self.assertIn(key, polled)

    def test_an_older_export_keeps_its_api_settings(self):
        settings, _ = self.bundled({"projectId": "p1", "apiSettings": RAW})
        self.assertEqual(settings, RAW)
        polled = main.merge_project_settings(main.BASE_CONFIG, settings)["power_endpoints"]
        self.assertIn("energy_saving_idle_his", polled)
        self.assertNotIn("cost_impact_hvac_his", polled)   # why the installed reports lacked Cost, CO2 and Energy Today

    def test_a_malformed_backend_settings_falls_back(self):
        settings, _ = self.bundled({"projectId": "p1", "apiSettings": RAW, "backendSettings": "not an object"})
        self.assertEqual(settings, RAW)


if __name__ == "__main__":
    unittest.main()
