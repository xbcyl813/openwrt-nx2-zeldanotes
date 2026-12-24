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
		echo -e "CONFIG_PACKAGE_python3=m\nCONFIG_PACKAGE_python3-sqlite3=m\nCONFIG_PACKAGE_rpcd=m\nCONFIG_PACKAGE_luci-base=m\nCONFIG_PACKAGE_nx2-zeldanotes=m\nCONFIG_PACKAGE_nx2-zeldanotes-atlas=m\nCONFIG_PACKAGE_luci-app-nx2-zeldanotes=m" >> .config && \
		make defconfig && \
		make package/nx2-zeldanotes/compile V=s && \
		make package/nx2-zeldanotes-atlas/compile V=s && \
		make package/luci-app-nx2-zeldanotes/compile V=s

clean:
	find . -type d -name __pycache__ -exec rm -rf {} +
