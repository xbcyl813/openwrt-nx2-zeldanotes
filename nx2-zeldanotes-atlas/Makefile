# SPDX-License-Identifier: AGPL-3.0-only
# Optional map atlas / assets data pack for nx2-zeldanotes.
# Contains Ocarina Atlas (AGPL-3.0) and Clawshot (MIT) derived data, plus UI
# assets whose redistribution rights must be checked by the packager.
include $(TOPDIR)/rules.mk

PKG_NAME:=nx2-zeldanotes-atlas
PKG_VERSION:=0.1.0
PKG_RELEASE:=1
PKG_LICENSE:=AGPL-3.0-only
PKG_LICENSE_FILES:=files/usr/share/nx2-zeldanotes/static/atlas/LICENSE-Ocarina-Atlas.txt \
	files/usr/share/nx2-zeldanotes/static/atlas/LICENSE-Clawshot-MIT.txt NOTICE.txt
PKG_ARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/nx2-zeldanotes-atlas
  SECTION:=net
  CATEGORY:=Network
  TITLE:=Map atlas and UI assets for nx2-zeldanotes
  DEPENDS:=+nx2-zeldanotes
endef

define Package/nx2-zeldanotes-atlas/description
 Optional ~8.7 MB data pack: Ocarina Atlas SVG maps, collectible JSON, hall
 portraits and phone UI assets. Install only when flash/USB space permits;
 nx2-zeldanotes core works without it (map atlas pages will be empty).
endef

define Build/Compile
endef

define Package/nx2-zeldanotes-atlas/install
	$(INSTALL_DIR) $(1)/usr/share/nx2-zeldanotes/static
	$(CP) ./files/usr/share/nx2-zeldanotes/static/atlas.json $(1)/usr/share/nx2-zeldanotes/static/
	$(CP) -r ./files/usr/share/nx2-zeldanotes/static/atlas $(1)/usr/share/nx2-zeldanotes/static/
	$(CP) -r ./files/usr/share/nx2-zeldanotes/static/assets $(1)/usr/share/nx2-zeldanotes/static/
	$(INSTALL_DATA) ./NOTICE.txt $(1)/usr/share/nx2-zeldanotes/static/ATTRIBUTION.txt
endef

$(eval $(call BuildPackage,nx2-zeldanotes-atlas))
