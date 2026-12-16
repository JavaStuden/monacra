"""Check a Monarca distribution IPA without extracting files or printing credentials."""
import argparse
import json
import plistlib
import re
import sys
import zipfile
from pathlib import Path


def check(ipa):
    src = Path(__file__).resolve().parents[1] / "src"
    manifest = json.loads((src / "manifest.json").read_bytes())
    ios = manifest["app-plus"]["distribute"]["ios"]
    expected = plistlib.loads((src / "Info.plist").read_bytes()).get("FacebookClientToken")
    plugin = src / "uni_modules/monarca-facebook-events/utssdk/app-ios"
    config = plistlib.loads((plugin / "info.plist").read_bytes())
    with zipfile.ZipFile(ipa) as archive:
        names = archive.namelist()
        main, = [n for n in names if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", n)]
        base = main.removesuffix("Info.plist")
        info = plistlib.loads(archive.read(main))
        js = archive.read(base + "Pandora/apps/" + manifest["appid"] + "/www/app-service.js")
        frameworks = base + "Frameworks/"
        bridge = "unimoduleMonarcaFacebookEvents"
        native = archive.read(frameworks + bridge + ".framework/" + bridge)
        core_info = plistlib.loads(
            archive.read(frameworks + "FBSDKCoreKit.framework/Info.plist")
        )
        skan = {entry.get("SKAdNetworkIdentifier") for entry in info.get("SKAdNetworkItems", [])}
        checks = {
            "ZIP integrity": len(names) == len(set(names)) and archive.testzip() is None,
            "Bundle ID": info.get("CFBundleIdentifier") == ios["appid"],
            "Version and build": info.get("CFBundleShortVersionString") == manifest["versionName"]
                and info.get("CFBundleVersion") == manifest["versionCode"],
            "ATT purpose": bool(config.get("NSUserTrackingUsageDescription"))
                and info.get("NSUserTrackingUsageDescription") == config["NSUserTrackingUsageDescription"],
            "ATT native bridge": b"ATTrackingManager" in native and b"requestTrackingAuthorization" in native,
            "Meta SDK": frameworks + "FBSDKCoreKit.framework/FBSDKCoreKit" in names,
            "Meta SDK version": core_info.get("CFBundleVersion") == "19.0.1",
            "Meta App ID": info.get("FacebookAppID") == config["FacebookAppID"],
            "Client token matches local configuration": bool(expected) and info.get("FacebookClientToken") == expected,
            "Automatic events disabled": info.get("FacebookAutoLogAppEventsEnabled") is False,
            "IDFA collection disabled": info.get("FacebookAdvertiserIDCollectionEnabled") is False,
            "Meta metadata collection disabled": info.get("FBSDKAutoLogMetaDataEnabled") is False
                and info.get("FBSDKAutoLogProductImprovementEnabled") is False,
            "SKAdNetwork": info.get("FacebookSKAdNetworkReportEnabled") is True
                and all(entry["SKAdNetworkIdentifier"] in skan for entry in config["SKAdNetworkItems"]),
            "Settings controls": all(js.count(key) >= 2 for key in (b"metaAdsConsent", b"metaAdsStop", b"metaAdsDisclosure")),
            "ATT callbacks": b"requestTrackingByJs" in js and b"trackingStatusByJs" in js,
        }
    for name, ok in checks.items():
        print("PASS" if ok else "FAIL", name)
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ipa", type=Path)
    args = parser.parse_args()
    try:
        sys.exit(check(args.ipa))
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, plistlib.InvalidFileException):
        sys.exit("Cannot validate the IPA. Check the archive, project files and local Info.plist.")
