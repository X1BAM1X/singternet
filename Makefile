# SPDX-License-Identifier: GPL-3.0-or-later
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-singternet
PKG_VERSION:=1.0.0
PKG_RELEASE:=1
PKG_LICENSE:=GPL-3.0-or-later

include $(INCLUDE_DIR)/package.mk

define Package/luci-app-singternet
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=LuCI support for Singternet sing-box proxy manager
  DEPENDS:=+luci-base +sing-box +rpcd-mod-file +ucode +kmod-tun
  PKGARCH:=all
endef

define Package/luci-app-singternet/description
  LuCI app for managing the sing-box-raw service, proxy protocols, subscriptions and rule sets.
endef

define Build/Compile
endef

define Package/luci-app-singternet/install
	$(CP) ./root/* $(1)/
endef

$(eval $(call BuildPackage,luci-app-singternet))
