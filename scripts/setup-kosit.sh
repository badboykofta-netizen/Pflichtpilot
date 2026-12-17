#!/usr/bin/env bash
# Lädt den KoSIT-Validator (Maven Central) und die XRechnung-Konfiguration (GitHub). 0 €.
set -euo pipefail
DIR="${KOSIT_DIR:-tools/kosit}"
VALIDATOR_VERSION=1.6.3
CFG_TAG=v2026-08-31
CFG_ZIP=xrechnung-3.0.2-validator-configuration-2026-08-31.zip
mkdir -p "$DIR"
curl -fsSL -o "$DIR/validator.jar" "https://repo1.maven.org/maven2/org/kosit/validator/$VALIDATOR_VERSION/validator-$VALIDATOR_VERSION-standalone.jar"
curl -fsSL -o "$DIR/cfg.zip" "https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/download/$CFG_TAG/$CFG_ZIP"
rm -rf "$DIR/cfg" && unzip -qo "$DIR/cfg.zip" -d "$DIR/cfg" && rm "$DIR/cfg.zip"
echo "KoSIT-Validator bereit in $DIR (Java 11+ nötig)"
