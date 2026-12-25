VERSION:=0.1.0
SDK_DIR?=~/openwrt-sdk
REPO_DIR:=$(CURDIR)
SDK_ABS:=$(abspath $(SDK_DIR))

.PHONY: check sync compile-only build clean

check:
	bash scripts/check-nx2-zeldanotes-tree.sh

sync:
	@test -d "$(SDK_DIR)/package" || { echo "SDK_DIR not found: $(SDK_DIR)"; exit 1; }
	mkdir -p "$(SDK_DIR)/package/nx2-zeldanotes" "$(SDK_DIR)/package/nx2-zeldanotes-atlas" "$(SDK_DIR)/package/luci-app-nx2-zeldanotes"
	cp -r nx2-zeldanotes/. "$(SDK_DIR)/package/nx2-zeldanotes/"
	cp -r nx2-zeldanotes-atlas/. "$(SDK_DIR)/package/nx2-zeldanotes-atlas/"
	cp -r luci-app-nx2-zeldanotes/. "$(SDK_DIR)/package/luci-app-nx2-zeldanotes/"
	rm -rf "$(SDK_DIR)/package/luci-app-nx2-zeldanotes/po"
	cp -r luci-app-nx2-zeldanotes/po "$(SDK_DIR)/package/luci-app-nx2-zeldanotes/"
	@echo "synced to $(SDK_DIR)"

build: sync compile-only

compile-only:
	@if [ -n "$(PKG_VERSION_OVERRIDE)" ]; then \
		for p in nx2-zeldanotes nx2-zeldanotes-atlas luci-app-nx2-zeldanotes; do \
			sed -i "s/^PKG_VERSION:=.*/PKG_VERSION:=$(PKG_VERSION_OVERRIDE)/g" "$(SDK_DIR)/package/$$p/Makefile"; \
		done; \
	fi
	rm -rf "$(SDK_DIR)/bin/packages" "$(SDK_DIR)/build_dir/target-"*/nx2-zeldanotes* "$(SDK_DIR)/build_dir/target-"*/luci-app-nx2-zeldanotes*
	cd "$(SDK_DIR)" && \
		PKGS='CONFIG_PACKAGE_python3=m CONFIG_PACKAGE_python3-sqlite3=m CONFIG_PACKAGE_rpcd=y CONFIG_PACKAGE_luci-base=y CONFIG_PACKAGE_nx2-zeldanotes=m CONFIG_PACKAGE_nx2-zeldanotes-atlas=m CONFIG_PACKAGE_luci-app-nx2-zeldanotes=m CONFIG_PACKAGE_luci-i18n-nx2-zeldanotes-zh-cn=m' && \
		printf '%s\n' CONFIG_HAVE_DOT_CONFIG=y CONFIG_ALL=n CONFIG_ALL_NONSHARED=n CONFIG_ALL_KMODS=n $$PKGS > .config && \
		make -r -s prepare-tmpinfo && \
		make -r -s scripts/config/conf && \
		./scripts/config/conf --defconfig=.config Config.in && \
		python3 "$(REPO_DIR)/scripts/minimize-sdk-config.py" --sdk "$(SDK_ABS)" && \
		mkdir -p staging_dir/target-*/stamp staging_dir/target-x86_64_musl/stamp && \
		export TOPDIR="$(SDK_ABS)" OPENWRT_BUILD=1 GNU_HOST_NAME="$$(scripts/config.guess)" HOST_OS="$$(uname)" HOST_ARCH="$$(uname -m)" && \
		export PATH="$(SDK_ABS)/staging_dir/host/bin:$(SDK_ABS)/staging_dir/hostpkg/bin:$$PATH" && \
		make -r -C package/feeds/luci/luci-base host-compile && \
		make -r -C package/nx2-zeldanotes compile && \
		make -r -C package/nx2-zeldanotes-atlas compile && \
		make -r -C package/luci-app-nx2-zeldanotes compile

clean:
	find . -type d -name __pycache__ -exec rm -rf {} +
