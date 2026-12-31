"""Check a Monarca distribution IPA without extracting files or printing credentials."""
import argparse
from datetime import datetime, timezone
import json
import plistlib
import re
import sys
import zipfile
from pathlib import Path


def app_store_profile_matches(data, bundle_id):
    # Read the embedded plist for a preflight check. Apple verifies the CMS signature.
    start = data.index(b"<?xml")
    end = data.index(b"</plist>", start) + len(b"</plist>")
    profile = plistlib.loads(data[start:end])
    entitlements = profile["Entitlements"]
    return (
        entitlements.get("application-identifier") == f"G4A5C7LTR4.{bundle_id}"
        and entitlements.get("get-task-allow") is False
        and "ProvisionedDevices" not in profile
        and not profile.get("ProvisionsAllDevices")
        and profile["ExpirationDate"].replace(tzinfo=timezone.utc) > datetime.now(timezone.utc)
    )


def check(ipa):
    src = Path(__file__).resolve().parents[1] / "src"
    manifest = json.loads((src / "manifest.json").read_bytes())
    ios = manifest["app-plus"]["distribute"]["ios"]
    expected = plistlib.loads((src / "Info.plist").read_bytes()).get("FacebookClientToken")
    plugin = src / "uni_modules/monarca-facebook-events/utssdk/app-ios"
    config = plistlib.loads((plugin / "info.plist").read_bytes())
    pods = json.loads((plugin / "config.json").read_bytes())["dependencies-pods"]
    sdk_version, = [pod["version"] for pod in pods if pod["name"] == "FBSDKCoreKit"]
    with zipfile.ZipFile(ipa) as archive:
        names = archive.namelist()
        main, = [n for n in names if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", n)]
        base = main.removesuffix("Info.plist")
        info = plistlib.loads(archive.read(main))
        www = base + "Pandora/apps/" + manifest["appid"] + "/www/"
        resources = json.loads(archive.read(www + "manifest.json"))
        js = archive.read(www + "app-service.js")
        frameworks = base + "Frameworks/"
        bridge = "unimoduleMonarcaFacebookEvents"
        native = archive.read(frameworks + bridge + ".framework/" + bridge)
        core_info = plistlib.loads(
            archive.read(frameworks + "FBSDKCoreKit.framework/Info.plist")
        )
        skan = {entry.get("SKAdNetworkIdentifier") for entry in info.get("SKAdNetworkItems", [])}
        print("IPA version:", info.get("CFBundleShortVersionString"), "build:", info.get("CFBundleVersion"))
        print("Expected:", manifest["versionName"], "build:", manifest["versionCode"])
        checks = {
            "ZIP integrity": len(names) == len(set(names)) and archive.testzip() is None,
            "Bundle ID": info.get("CFBundleIdentifier") == ios["appid"],
            "Version and build": info.get("CFBundleShortVersionString") == manifest["versionName"]
                and info.get("CFBundleVersion") == manifest["versionCode"],
            "Embedded uni-app resource identity": resources.get("id") == manifest["appid"]
                and resources["version"]["name"] == info.get("CFBundleShortVersionString")
                and str(resources["version"]["code"]) == info.get("CFBundleVersion"),
            "Monarca App Store profile": app_store_profile_matches(
                archive.read(base + "embedded.mobileprovision"), ios["appid"]
            ),
            "ATT purpose": bool(config.get("NSUserTrackingUsageDescription"))
                and info.get("NSUserTrackingUsageDescription") == config["NSUserTrackingUsageDescription"],
            "ATT native bridge": b"ATTrackingManager" in native and b"requestTrackingAuthorization" in native,
            "Meta SDK": frameworks + "FBSDKCoreKit.framework/FBSDKCoreKit" in names,
            "Meta SDK version": bool(sdk_version) and core_info.get("CFBundleVersion") == sdk_version,
            "Meta App ID": info.get("FacebookAppID") == config["FacebookAppID"],
            "Client token matches local configuration": bool(expected) and info.get("FacebookClientToken") == expected,
            "Automatic initialization off in plist": info.get("FacebookAutoInitEnabled") is False,
            "Automatic events off in plist": info.get("FacebookAutoLogAppEventsEnabled") is False,
            "IDFA collection off in plist": info.get("FacebookAdvertiserIDCollectionEnabled") is False,
            "SKAdNetwork": info.get("FacebookSKAdNetworkReportEnabled") is True
                and all(entry["SKAdNetworkIdentifier"] in skan for entry in config["SKAdNetworkItems"]),
            "Settings controls": all(js.count(key) >= 2 for key in (b"metaAdsConsent", b"metaAdsStop", b"metaAdsDisclosure")),
            "ATT callbacks": b"requestTrackingByJs" in js and b"trackingStatusByJs" in js,
        }
        for flag in ("FBSDKAutoLogMetaDataEnabled", "FBSDKAutoLogProductImprovementEnabled"):
            if sdk_version == "18.0.3" and flag not in config and flag not in info:
                print("SKIP", flag, "not declared in the 18.0.3 release configuration")
                continue
            checks[flag + " off in plist"] = info.get(flag) is False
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
