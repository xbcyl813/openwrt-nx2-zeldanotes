# SPDX-License-Identifier: GPL-3.0-or-later
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-nx2-zeldanotes
PKG_VERSION:=0.1.0
PKG_RELEASE:=1
LUCI_TITLE:=LuCI support for local Zelda Notes server
LUCI_DEPENDS:=+nx2-zeldanotes +luci-base +rpcd
LUCI_PKGARCH:=all
PKG_PO_VERSION?=0.$(shell date +%y%m%d).$(shell date +%H%M%S)

define Package/$(PKG_NAME)/postinst
#!/bin/sh
if [ -z "$${IPKG_INSTROOT}" ]; then
	rm -rf /tmp/luci-indexcache /tmp/luci-modulecache/
	/etc/init.d/rpcd reload >/dev/null 2>&1
fi
exit 0
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
