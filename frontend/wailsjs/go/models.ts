export namespace main {
	
	export class TransferView {
	    from: string;
	    to: string;
	    amount: number;
	    mint: string;
	    decimals: number;
	    symbol: string;
	
	    static createFrom(source: any = {}) {
	        return new TransferView(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.from = source["from"];
	        this.to = source["to"];
	        this.amount = source["amount"];
	        this.mint = source["mint"];
	        this.decimals = source["decimals"];
	        this.symbol = source["symbol"];
	    }
	}
	export class TxView {
	    signature: string;
	    blockTime: number;
	    fee: number;
	    delta: number;
	    failed: boolean;
	    transfers: TransferView[];
	
	    static createFrom(source: any = {}) {
	        return new TxView(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.signature = source["signature"];
	        this.blockTime = source["blockTime"];
	        this.fee = source["fee"];
	        this.delta = source["delta"];
	        this.failed = source["failed"];
	        this.transfers = this.convertValues(source["transfers"], TransferView);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace solana {
	
	export class Transfer {
	    From: string;
	    To: string;
	    Amount: number;
	    Mint: string;
	    Decimals: number;
	    ProgramID: string;
	    Kind: string;
	
	    static createFrom(source: any = {}) {
	        return new Transfer(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.From = source["From"];
	        this.To = source["To"];
	        this.Amount = source["Amount"];
	        this.Mint = source["Mint"];
	        this.Decimals = source["Decimals"];
	        this.ProgramID = source["ProgramID"];
	        this.Kind = source["Kind"];
	    }
	}

}

