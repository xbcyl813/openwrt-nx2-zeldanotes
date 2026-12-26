# SPDX-License-Identifier: GPL-3.0-or-later
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-nx2-zeldanotes
PKG_VERSION:=0.1.1
PKG_RELEASE:=1
LUCI_TITLE:=LuCI support for local Zelda Notes server
LUCI_DEPENDS:=+nx2-zeldanotes +luci-base +rpcd
LUCI_PKGARCH:=all
PKG_PO_VERSION?=0.$(shell date +%y%m%d).$(shell date +%H%M%S)

define Package/$(PKG_NAME)/postinst
#!/bin/sh
# luci.mk installs root/ files with 0644; rpcd requires the executable bit.
if [ -n "$${IPKG_INSTROOT}" ]; then
	chmod 755 "$${IPKG_INSTROOT}/usr/libexec/rpcd/nx2-zeldanotes"
else
	chmod 755 /usr/libexec/rpcd/nx2-zeldanotes
	rm -rf /tmp/luci-indexcache /tmp/luci-modulecache/
	/etc/init.d/rpcd reload >/dev/null 2>&1
fi
exit 0
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
