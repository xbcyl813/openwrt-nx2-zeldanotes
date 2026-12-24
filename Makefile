VERSION:=1.0.0
SDK_DIR?=~/openwrt-sdk

.PHONY: check sync build clean

check:
	bash scripts/check-nx2-zeldanotes-tree.sh

sync:
	@test -d "$(SDK_DIR)/package" || { echo "SDK_DIR not found: $(SDK_DIR)"; exit 1; }
	mkdir -p "$(SDK_DIR)/package/nx2-zeldanotes" "$(SDK_DIR)/package/nx2-zeldanotes-atlas" "$(SDK_DIR)/package/luci-app-nx2-zeldanotes"
	cp -r nx2-zeldanotes/. "$(SDK_DIR)/package/nx2-zeldanotes/"
	cp -r nx2-zeldanotes-atlas/. "$(SDK_DIR)/package/nx2-zeldanotes-atlas/"
	cp -r luci-app-nx2-zeldanotes/. "$(SDK_DIR)/package/luci-app-nx2-zeldanotes/"
	@echo "synced to $(SDK_DIR)"

build: sync
	cd "$(SDK_DIR)" && \
		PKGS='CONFIG_PACKAGE_python3=m CONFIG_PACKAGE_python3-sqlite3=m CONFIG_PACKAGE_rpcd=y CONFIG_PACKAGE_luci-base=y CONFIG_PACKAGE_nx2-zeldanotes=m CONFIG_PACKAGE_nx2-zeldanotes-atlas=m CONFIG_PACKAGE_luci-app-nx2-zeldanotes=m' && \
		printf '%s\n' CONFIG_HAVE_DOT_CONFIG=y $$PKGS > .config && \
		(make defconfig || true) && \
		awk '/^[[:space:]]*(menu)?config PACKAGE_/ { s="CONFIG_" $$2 "=n"; if (s !~ /^CONFIG_PACKAGE_(python3|python3-sqlite3|rpcd|luci-base|nx2-zeldanotes|nx2-zeldanotes-atlas|luci-app-nx2-zeldanotes)=n$$/) print s }' tmp/.config-package.in > .config.min && \
		grep -v '^CONFIG_PACKAGE_' .config >> .config.min && \
		printf '%s\n' $$PKGS >> .config.min && \
		mv .config.min .config && \
		make package/nx2-zeldanotes/compile V=s && \
		make package/nx2-zeldanotes-atlas/compile V=s && \
		make package/luci-app-nx2-zeldanotes/compile V=s

clean:
	find . -type d -name __pycache__ -exec rm -rf {} +
