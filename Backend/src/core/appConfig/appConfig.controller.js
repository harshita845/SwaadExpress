import { AppConfig } from './appConfig.model.js';

export const getAppConfigs = async (req, res) => {
    try {
        const configs = await AppConfig.find();
        res.status(200).json({ success: true, data: configs });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
};

export const getAppConfigByName = async (req, res) => {
    try {
        const { appName } = req.params;
        const config = await AppConfig.findOne({ appName });
        // Nothing set for this app yet is a normal answer (it then uses its own colours), not an error.
        res.status(200).json({ success: true, data: config || null });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
};

export const updateAppConfig = async (req, res) => {
    try {
        const { appName } = req.params;
        const { primaryColor, secondaryColor, logoUrl, fontFamily } = req.body;
        
        let config = await AppConfig.findOne({ appName });
        if (!config) {
            config = new AppConfig({ appName, primaryColor, secondaryColor, logoUrl, fontFamily });
        } else {
            if (primaryColor) config.primaryColor = primaryColor;
            if (secondaryColor) config.secondaryColor = secondaryColor;
            if (logoUrl !== undefined) config.logoUrl = logoUrl;
            if (fontFamily) config.fontFamily = fontFamily;
        }
        await config.save();
        res.status(200).json({ success: true, data: config, message: 'Configuration updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
};
