# SPDX-License-Identifier: AGPL-3.0-only
# Place this directory at package/nx2-zeldanotes inside an OpenWrt SDK.
# Bundled map/collectible data from Ocarina Atlas is AGPL-3.0-only, so the
# combined package is licensed AGPL-3.0-only (server code itself is GPL-3.0-or-later).
include $(TOPDIR)/rules.mk

PKG_NAME:=nx2-zeldanotes
PKG_VERSION:=0.1.1
PKG_RELEASE:=1
PKG_LICENSE:=AGPL-3.0-only
PKG_LICENSE_FILES:=files/usr/share/nx2-zeldanotes/static/atlas/LICENSE-Ocarina-Atlas.txt \
	files/usr/share/nx2-zeldanotes/static/atlas/LICENSE-Clawshot-MIT.txt NOTICE.txt
# NOTE: confirm upstream licensing before public redistribution; bundled data
# includes Ocarina Atlas (AGPL-3.0) and Clawshot (MIT) derived assets.
PKG_ARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/nx2-zeldanotes
  SECTION:=net
  CATEGORY:=Network
  TITLE:=Local Zelda Notes (OoT Switch 2) server
  DEPENDS:=+python3 +python3-sqlite3
endef

define Package/nx2-zeldanotes/description
 Self-hosted offline Zelda Notes server for The Legend of Zelda: Ocarina of Time
 (Switch 2). Speaks NPLN gRPC over cleartext h2c on :6677 and serves the phone
 UI (with bundled Ocarina Atlas maps, collectible data and UI assets) + API
 on :6678. Disabled by default: before enabling, the router must
 block Nintendo servers (via luci-app-switch2-block or AdGuard Home); a
 pre-enable check refuses to start if Nintendo hosts are reachable.
endef

define Package/nx2-zeldanotes/conffiles
/etc/config/nx2-zeldanotes
endef

define Package/nx2-zeldanotes/postinst
#!/bin/sh
if [ -z "$${IPKG_INSTROOT}" ]; then
	# Deliberately NOT enabled on install: the user must verify Nintendo
	# servers are blocked and explicitly enable the service in LuCI.
	rm -rf /tmp/luci-indexcache /tmp/luci-modulecache/
fi
exit 0
endef

define Package/nx2-zeldanotes/prerm
#!/bin/sh
if [ -z "$${IPKG_INSTROOT}" ]; then
	/etc/init.d/nx2-zeldanotes stop >/dev/null 2>&1
	/etc/init.d/nx2-zeldanotes disable >/dev/null 2>&1
fi
exit 0
endef

define Build/Compile
endef

define Package/nx2-zeldanotes/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/usr/lib/nx2-zeldanotes
	$(INSTALL_DIR) $(1)/usr/share/nx2-zeldanotes/static
	$(INSTALL_DIR) $(1)/etc/config $(1)/etc/init.d
	$(INSTALL_BIN) ./files/usr/bin/nx2-zeldanotes-server.py $(1)/usr/bin/nx2-zeldanotes-server
	$(INSTALL_DATA) ./files/usr/lib/nx2-zeldanotes/grpc_compat.py $(1)/usr/lib/nx2-zeldanotes/
	$(INSTALL_DATA) ./files/usr/lib/nx2-zeldanotes/uci_config.py $(1)/usr/lib/nx2-zeldanotes/
	$(INSTALL_DATA) ./files/usr/lib/nx2-zeldanotes/nintendo_block_check.py $(1)/usr/lib/nx2-zeldanotes/
	$(INSTALL_DATA) ./files/usr/share/nx2-zeldanotes/static/index.html $(1)/usr/share/nx2-zeldanotes/static/
	$(INSTALL_DATA) ./files/usr/share/nx2-zeldanotes/static/style.css $(1)/usr/share/nx2-zeldanotes/static/
	$(INSTALL_DATA) ./files/usr/share/nx2-zeldanotes/static/app.js $(1)/usr/share/nx2-zeldanotes/static/
	$(INSTALL_DATA) ./files/usr/share/nx2-zeldanotes/static/atlas.json $(1)/usr/share/nx2-zeldanotes/static/
	$(CP) -r ./files/usr/share/nx2-zeldanotes/static/atlas $(1)/usr/share/nx2-zeldanotes/static/
	$(CP) -r ./files/usr/share/nx2-zeldanotes/static/assets $(1)/usr/share/nx2-zeldanotes/static/
	$(INSTALL_DATA) ./NOTICE.txt $(1)/usr/share/nx2-zeldanotes/static/ATTRIBUTION.txt
	$(INSTALL_CONF) ./files/etc/config/nx2-zeldanotes $(1)/etc/config/nx2-zeldanotes
	$(INSTALL_BIN) ./files/etc/init.d/nx2-zeldanotes $(1)/etc/init.d/nx2-zeldanotes
endef

$(eval $(call BuildPackage,nx2-zeldanotes))
