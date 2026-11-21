export namespace solana {
	
	export class Transfer {
	    From: string;
	    To: string;
	    Amount: number;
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
	        this.ProgramID = source["ProgramID"];
	        this.Kind = source["Kind"];
	    }
	}

}

